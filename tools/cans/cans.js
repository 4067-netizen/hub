const $ = s => document.querySelector(s);
const SUF = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
const MAXLVL = 200;

const fmt = n => {
  if(!isFinite(n)) return "∞";
  if(n < 1000) return n.toFixed(2);
  const t = Math.floor(Math.log10(n) / 3);
  if(t >= SUF.length) return n.toExponential(2);
  return (n / 10 ** (t * 3)).toFixed(1) + SUF[t];
};

const S = {
  inv: 0, cash: 0, price: 0.05, demand: 1, total: 0, clicks: 0,
  mult: 1, brand: 0, phase: 0, mkts: 0,
  owned: {}, perks: {}, projects: {},
};

const PHASES = [
  "Phase 1 — the alley", "Phase 2 — the route", "Phase 3 — the contract",
  "Phase 4 — the plant", "Phase 5 — the caffeine", "Phase 6 — after",
  "Phase 7 — the sea", "Phase 8 — nothing left",
];

const UP = [
  { id:"glove", name:"work gloves",   desc:"+1 per can",     at:0,     base:18,     grow:1.2,  run:s => s.click += 1 },
  { id:"alu",   name:"aluminium",     desc:"+4% base price", at:0,     base:40,     grow:1.22, run:s => s.price *= 1.04 },
  { id:"kid",   name:"scrap kid",     desc:"+0.4 cans/sec",  at:40,    base:70,     grow:1.18, run:s => s.rate += 0.4 },
  { id:"cart",  name:"shopping cart", desc:"+1.5 cans/sec",  at:150,   base:260,    grow:1.19, run:s => s.rate += 1.5 },
  { id:"shift", name:"night shift",   desc:"+9 cans/sec",    at:600,   base:2400,   grow:1.2,  run:s => s.rate += 9 },
  { id:"plant", name:"the plant",     desc:"+40 cans/sec",   at:2500,  base:14000,  grow:1.22, run:s => s.rate += 40 },
  { id:"loop",  name:"close the loop",desc:"+400 cans/sec",  at:12000, base:180000, grow:1.25, run:s => s.rate += 400 },
  { id:"rig",   name:"the rig",       desc:"+2K cans/sec",   at:40000, base:1.6e6,  grow:1.3,  run:s => s.rate += 2000 },
  { id:"mill",  name:"the mill",      desc:"+15K cans/sec",  at:200000,base:2.4e7,  grow:1.35, run:s => s.rate += 15000 },
  { id:"sea",   name:"the sea",       desc:"+120K cans/sec", at:1e6,   base:6e8,    grow:1.4,  run:s => s.rate += 120000 },
  { id:"void",  name:"the void",      desc:"+900K cans/sec", at:4e6,   base:5e9,    grow:1.45, run:s => s.rate += 900000 },
];

const PROJECTS = [
  { id:"contract", name:"a recycler contract", desc:"unlocks the marketing desk",
    at:80, cost:250, log:"a contract. a real one. with a stamp." },
  { id:"auto", name:"standing order", desc:"stock sells itself",
    at:400, cost:2500, log:"they come for the cans now. you don't call." },
  { id:"route", name:"the route", desc:"+50% all output",
    at:1500, cost:25000, log:"five streets. then ten." },
  { id:"brandmark", name:"brand mark", desc:"price stops decaying past a floor",
    at:6000, cost:400000, log:"a name on the can. people pay for the name." },
  { id:"synd", name:"the syndicate", desc:"+100% all output",
    at:30000, cost:8e6, log:"you stop counting in ones." },
  { id:"caff", name:"the caffeine", desc:"+200% all output",
    at:150000, cost:4e8, log:"the caffeine is in the walls." },
  { id:"sea", name:"fill the sea", desc:"+400% all output",
    at:800000, cost:2e10, log:"the sea is aluminium." },
  { id:"void", name:"the void", desc:"+900% all output",
    at:4e6, cost:9e11, log:"nothing left to crush. so you crush." },
];

const PERKS = [
  { id:"hands", name:"bigger hands", desc:"+100% per can",          base:1 },
  { id:"loyal", name:"loyalty",      desc:"+20% all output",        base:2 },
  { id:"recog", name:"recognition",  desc:"+25% brand",             base:3 },
  { id:"head",  name:"head start",   desc:"begin with a scrap kid", base:2 },
  { id:"floor", name:"price floor",  desc:"+15% base price",        base:4 },
];

let P = { click: 1, rate: 0, price: 0.05 };

const outMul = () => S.mult
  * (S.projects.route ? 1.5 : 1) * (S.projects.synd ? 2 : 1)
  * (S.projects.caff ? 3 : 1) * (S.projects.sea ? 5 : 1) * (S.projects.void ? 10 : 1)
  * (1 + 0.2 * (S.perks.loyal || 0));

function recalc(){
  P = { click: 1, rate: 0, price: 0.05 };
  P.click *= 1 + (S.perks.hands || 0);
  for(const u of UP){
    const n = S.owned[u.id] || 0;
    for(let i = 0; i < n; i++) u.run(P);
  }
  P.price *= 1 + 0.15 * (S.perks.floor || 0);
}

const cost = u => {
  const c = u.base * Math.pow(u.grow, S.owned[u.id] || 0);
  return Number.isFinite(c) ? Math.floor(c) : Infinity;
};
const perkCost = k => Math.floor(k.base * Math.pow(1.6, S.perks[k.id] || 0));
const rate = () => P.rate * outMul();
const mktCost = () => Math.floor(25 * Math.pow(1.6, S.mkts));
const floorPrice = () => (S.projects.brandmark ? P.price * 0.35 : 0.01);

function line(txt, hi){
  const p = document.createElement("p");
  if(hi) p.className = "hi";
  p.textContent = txt;
  $("#log").prepend(p);
}

function make(){
  const g = P.click * S.mult;
  S.inv += g; S.total += g; S.clicks++;
  checkPhase();
}

function sellAll(){
  if(S.inv <= 0) return;
  S.cash += S.inv * Math.max(P.price * S.demand, floorPrice()) * outMul();
  S.price = Math.max(P.price * Math.pow(0.9975, S.inv), P.price * 0.25);
  S.demand = Math.max(S.demand * Math.pow(0.999, S.inv), 0.15);
  S.inv = 0;
}

function marketing(){
  const c = mktCost();
  if(S.cash < c || S.demand >= 3) return;
  S.cash -= c; S.mkts++;
  S.demand = Math.min(S.demand + 0.3, 3);
  paintStats();
}

let shopSig = "", brandSig = "", projSig = "";

function wire(el, fn){
  let held = null, lastDown = 0;
  const stop = () => {
    if(!held) return;
    clearTimeout(held.t);
    cancelAnimationFrame(held.r);
    held = null;
  };
  el.addEventListener("pointerdown", e => {
    if(e.button) return;
    e.preventDefault();
    lastDown = performance.now();
    stop(); fn();
    const tk = { t: 0, r: 0 };
    held = tk;
    tk.t = setTimeout(() => {
      if(held !== tk) return;
      let last = performance.now(), acc = 0;
      const loop = now => {
        if(held !== tk) return;
        acc += now - last; last = now;
        let n = 0;
        while(acc >= 3.4 && n < 24){ acc -= 3.4; fn(); n++; }
        tk.r = requestAnimationFrame(loop);
      };
      tk.r = requestAnimationFrame(loop);
    }, 350);
  });
  el.addEventListener("pointerup", stop);
  el.addEventListener("pointercancel", stop);
  el.addEventListener("pointerleave", stop);
  el.onclick = () => { if(performance.now() - lastDown < 250) return; fn(); };
}

function renderShop(){
  const box = $("#shop");
  box.innerHTML = "";
  for(const u of UP){
    if(S.total < u.at) continue;
    const maxed = (S.owned[u.id] || 0) >= MAXLVL;
    const c = cost(u);
    const b = document.createElement("button");
    b.className = "up";
    b.dataset.id = u.id;
    b.dataset.cost = maxed ? 0 : c;
    b.dataset.max = maxed ? "1" : "0";
    b.disabled = maxed || S.cash < c;
    b.innerHTML = `${u.name}${S.owned[u.id] ? " ×" + S.owned[u.id] : ""}
      <small>${u.desc}</small><span class="cost">${maxed ? "MAX" : fmt(c)}</span>`;
    if(!maxed) wire(b, () => buy(u));
    box.appendChild(b);
  }
}

function buy(u){
  if((S.owned[u.id] || 0) >= MAXLVL) return;
  const c = cost(u);
  if(S.cash < c) return;
  S.cash -= c;
  S.owned[u.id] = (S.owned[u.id] || 0) + 1;
  recalc(); paintStats(); save();
}

function renderProj(){
  const box = $("#proj");
  box.innerHTML = "";
  for(const p of PROJECTS){
    if(S.projects[p.id] || S.total < p.at) continue;
    const b = document.createElement("button");
    b.className = "up proj";
    b.dataset.cost = p.cost;
    b.disabled = S.cash < p.cost;
    b.innerHTML = `${p.name}<small>${p.desc}</small><span class="cost">${fmt(p.cost)}</span>`;
    b.onclick = () => {
      if(S.cash < p.cost || S.projects[p.id]) return;
      S.cash -= p.cost;
      S.projects[p.id] = 1;
      line(p.log, true);
      recalc(); renderProj(); paintStats(); save();
    };
    box.appendChild(b);
  }
}

function renderBrand(){
  const box = $("#brandShop");
  if(!box) return;
  box.innerHTML = "";
  for(const k of PERKS){
    const lvl = S.perks[k.id] || 0;
    const c = perkCost(k);
    const b = document.createElement("button");
    b.className = "up";
    b.dataset.id = k.id;
    b.dataset.cost = c;
    b.disabled = S.brand < c;
    b.innerHTML = `${k.name}${lvl ? " ×" + lvl : ""}
      <small>${k.desc}</small><span class="cost">${c} brand</span>`;
    wire(b, () => buyPerk(k));
    box.appendChild(b);
  }
  $("#brandHead").style.display = "block";
}

function buyPerk(k){
  const c = perkCost(k);
  if(S.brand < c) return;
  S.brand -= c;
  S.perks[k.id] = (S.perks[k.id] || 0) + 1;
  recalc(); paintStats(); save();
}

function sig(){
  return UP.filter(u => S.total >= u.at).length + ":" + S.total
    + "|" + PROJECTS.filter(p => S.projects[p.id] || S.total >= p.at).length
    + "|" + S.brand + ":" + JSON.stringify(S.perks);
}

function paintStats(){
  const s = sig();
  if(s !== shopSig){ shopSig = s; renderShop(); renderProj(); renderBrand(); }

  $("#inv").textContent = fmt(S.inv);
  $("#cash").textContent = fmt(S.cash);
  $("#price").textContent = fmt(P.price * S.demand);
  $("#dem").textContent = S.demand.toFixed(2);
  $("#cps").textContent = fmt(rate());
  $("#brand").textContent = S.brand;
  $("#phase").textContent = PHASES[S.phase];
  $("#demBar").style.width = Math.min(S.demand / 3, 1) * 100 + "%";
  $("#mkt").disabled = S.cash < mktCost() || S.demand >= 3 || !S.projects.contract;
  $("#prestige").style.display = S.total >= 1e6 ? "block" : "none";
  $("#mult").textContent = Math.round((S.mult - 1) * 100 + 10);

  document.querySelectorAll("#shop .up").forEach(b => {
    b.disabled = b.dataset.max === "1" || S.cash < +b.dataset.cost;
  });
  document.querySelectorAll("#proj .up").forEach(b => {
    b.disabled = S.cash < +b.dataset.cost;
  });
  document.querySelectorAll("#brandShop .up").forEach(b => {
    b.disabled = S.brand < +b.dataset.cost;
  });
}

function checkPhase(){
  let p = 0;
  PROJECTS.forEach((q, i) => { if(S.projects[q.id]) p = Math.max(p, i + 1); });
  if(p > S.phase){
    S.phase = Math.min(p, PHASES.length - 1);
    line("— " + PHASES[S.phase] + " —", true);
  }
}

function save(){ localStorage.setItem("cans.save", JSON.stringify(S)); }

function load(){
  try{
    const d = JSON.parse(localStorage.getItem("cans.save") || "null");
    if(!d) return;
    Object.assign(S, d);
    for(const k in S.owned) S.owned[k] = Math.min(S.owned[k], MAXLVL);
    if(!isFinite(S.cash)) S.cash = 1e12;
    if(!isFinite(S.brand)) S.brand = 1e6;
    if(!isFinite(S.total)) S.total = 1e7;
    if(!isFinite(S.inv)) S.inv = 0;
    if(!isFinite(S.price)) S.price = 1e6;
    recalc(); checkPhase();
  }catch(e){}
}

wire($("#make"), make);
wire($("#sell"), sellAll);
$("#mkt").onclick = marketing;

$("#prestige").onclick = () => {
  if(S.total < 1e6) return;
  const gain = Math.max(1, Math.floor(Math.sqrt(S.total / 1e6)
    * (1 + 0.25 * (S.perks.recog || 0))));
  S.brand += gain;
  S.mult += 0.1;
  S.cash = 0; S.inv = 0; S.total = 0; S.clicks = 0; S.phase = 0;
  S.price = 0.05; S.demand = 1; S.mkts = 0;
  S.owned = {}; S.projects = {};
  if(S.perks.head) S.owned.kid = S.perks.head;
  recalc();
  line(`rebrand. +${gain} brand. the bench starts ${Math.round((S.mult - 1) * 100)}% warmer.`, true);
  paintStats(); save();
};

setInterval(() => {
  const r = rate();
  S.inv += r / 10;
  S.total += r / 10;
  if(S.projects.auto && S.inv > 0) sellAll();
  S.demand = Math.min(S.demand + 0.0009, 3);
  S.price = Math.min(S.price + (P.price - S.price) * 0.002, P.price);
  checkPhase();
  paintStats();
  if(Math.random() < 0.1) save();
}, 100);

addEventListener("keydown", e => {
  if(e.code === "Space"){ e.preventDefault(); make(); }
  if(e.code === "Enter"){ e.preventDefault(); sellAll(); }
});

recalc(); load(); paintStats();
