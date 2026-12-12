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

const S = { cash: 0, total: 0, clicks: 0, mult: 1, brand: 0, phase: 0, owned: {}, perks: {} };

const PHASES = [
  ["Phase 1 — the alley", "CRUSH A CAN"],
  ["Phase 2 — the route", "CRUSH FASTER"],
  ["Phase 3 — the contract", "FEED THE MACHINE"],
  ["Phase 4 — the plant", "PULL THE LEVER"],
  ["Phase 5 — the caffeine", "POUR"],
  ["Phase 6 — after", "KEEP GOING"],
  ["Phase 7 — the sea", "FILL IT"],
  ["Phase 8 — nothing left", "STILL HERE"],
];
const GATES = [0, 40, 250, 1400, 7000, 40000, 150000, 600000];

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
  { id:"rig",  name:"the rig",             desc:"+2K cans/sec",        at:40000,base:1500000,grow:1.3, run:s => s.auto += 2000 },
  { id:"canal",name:"canal route",         desc:"income x2",           at:90000,base:6000000,grow:1.6, run:s => s.income *= 2 },
  { id:"mill", name:"the mill",            desc:"+15K cans/sec",       at:200000,base:25000000,grow:1.35,run:s => s.auto += 15000 },
  { id:"guild",name:"the guild",           desc:"income x2.5",         at:500000,base:120000000,grow:1.7,run:s => s.income *= 2.5 },
  { id:"sea",  name:"the sea",             desc:"+120K cans/sec",      at:1000000,base:600000000,grow:1.4,run:s => s.auto += 120000 },
  { id:"void", name:"the void",            desc:"income x4",           at:3000000,base:4000000000,grow:1.8,run:s => s.income *= 4 },
];

const PERKS = [
  { id:"hands", name:"bigger hands",  desc:"+100% per crush",   max:10, base:1 },
  { id:"loyal", name:"loyalty",       desc:"+20% all income",   max:15, base:2 },
  { id:"recog", name:"recognition",   desc:"+25% brand earned", max:8,  base:3 },
  { id:"head",  name:"head start",    desc:"begin with a scrap kid", max:5, base:2 },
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
  [300000,"the sea is aluminium. you filled it."],
  [800000,"there is nothing left to crush. so you crush."],
  [2000000,"the brand is worth more than the cans."],
  [5000000,"you rebrand. it is the only way to feel again."],
];

const stats = () => ({ val: 0.05, click: 1, auto: 0, income: 1 });

let P = stats();

function recalc(){
  P = stats();
  P.click *= 1 + (S.perks.hands || 0);
  P.income *= 1 + 0.2 * (S.perks.loyal || 0);
  for(const u of UP){
    const n = S.owned[u.id] || 0;
    for(let i = 0; i < n; i++) u.run(P);
  }
}

const cost = u => {
  const c = u.base * Math.pow(u.grow, S.owned[u.id] || 0);
  return Number.isFinite(c) ? Math.floor(c) : Infinity;
};
const rate = () => P.auto * P.income * S.mult;

function line(txt, hi){
  const p = document.createElement("p");
  if(hi) p.className = "hi";
  p.textContent = txt;
  $("#log").prepend(p);
}

let held = null, lastDown = 0;

function stopHold(){
  if(!held) return;
  clearTimeout(held.timer);
  cancelAnimationFrame(held.raf);
  held = null;
}

function wire(el, fn){
  el.addEventListener("pointerdown", e => {
    if(e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    lastDown = performance.now();
    stopHold();
    fn();

    const GAP = 1000 / 300;
    const token = { raf: 0, timer: 0, fn };
    held = token;

    token.timer = setTimeout(() => {
      if(held !== token) return;
      let last = performance.now(), acc = 0;
      const loop = t => {
        if(held !== token) return;
        acc += t - last;
        last = t;
        let n = 0;
        while(acc >= GAP && n < 24){ acc -= GAP; fn(); n++; }
        token.raf = requestAnimationFrame(loop);
      };
      token.raf = requestAnimationFrame(loop);
    }, 350);
  });

  el.onclick = () => {
    if(performance.now() - lastDown < 250) return;
    fn();
  };
}

addEventListener("pointerup", stopHold);
addEventListener("pointercancel", stopHold);
addEventListener("blur", stopHold);

let shopSig = -1, brandSig = '';

function renderShop(){
  const shop = $("#shop");
  shop.innerHTML = "";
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
    shop.appendChild(b);
  }
  shopSig = UP.filter(u => S.total >= u.at).length;
}

function refreshUp(b, u){
  b.innerHTML = `${u.name}${S.owned[u.id] ? " ×" + S.owned[u.id] : ""}
    <small>${u.desc}</small><span class="cost">${fmt(cost(u))}</span>`;
  const maxed = (S.owned[u.id] || 0) >= MAXLVL;
  b.dataset.cost = maxed ? 0 : cost(u);
  b.dataset.max = maxed ? "1" : "0";
  b.disabled = maxed || S.cash < cost(u);
}

function buy(u){
  if((S.owned[u.id] || 0) >= MAXLVL) return;
  const c = cost(u);
  if(S.cash < c) return;
  S.cash -= c;
  S.owned[u.id] = (S.owned[u.id] || 0) + 1;
  recalc();
  const b = document.querySelector(`#shop .up[data-id="${u.id}"]`);
  if(b) refreshUp(b, u);
  paintStats(); save();
}

function paintStats(){
  const sig = UP.filter(u => S.total >= u.at).length;
  if(sig !== shopSig && !held) renderShop();

  $("#cans").textContent = fmt(S.total);
  $("#cash").textContent = fmt(S.cash);
  $("#price").textContent = fmt(P.val * P.income * S.mult);
  $("#cps").textContent = fmt(rate());
  $("#phase").textContent = PHASES[S.phase][0];
  $("#crush").textContent = PHASES[S.phase][1];
  document.querySelectorAll("#shop .up").forEach(b => {
    b.disabled = b.dataset.max === "1" || S.cash < +b.dataset.cost;
  });
  $("#brand").textContent = S.brand;
  $("#prestige").style.display = S.total >= 1e6 ? "block" : "none";
  $("#mult").textContent = Math.round((S.mult - 1) * 100 + 25);
  const bsig = S.brand + ":" + JSON.stringify(S.perks);
  if(bsig !== brandSig) renderBrand();
  document.querySelectorAll("#brandShop .up").forEach(b => {
    b.disabled = b.dataset.max === "1" || S.brand < +b.dataset.cost;
  });
}

function buyPerk(k){
  const lvl = S.perks[k.id] || 0;
  if(lvl >= k.max) return;
  const c = perkCost(k);
  if(S.brand < c) return;
  S.brand -= c;
  S.perks[k.id] = lvl + 1;
  recalc();
  const b = document.querySelector(`#brandShop .up[data-id="${k.id}"]`);
  if(b){
    const maxed = S.perks[k.id] >= k.max;
    b.dataset.cost = maxed ? 0 : perkCost(k);
    b.dataset.max = maxed ? "1" : "0";
    b.disabled = maxed || S.brand < perkCost(k);
    b.innerHTML = `${k.name} ×${S.perks[k.id]}
      <small>${k.desc}</small><span class="cost">${maxed ? "MAX" : perkCost(k) + " brand"}</span>`;
    if(maxed){ b.onclick = null; }
  }
  paintStats(); save();
}

const perkCost = k => Math.floor(k.base * ((S.perks[k.id] || 0) + 1));

function renderBrand(){
  const any = S.brand > 0 || Object.keys(S.perks).length;
  $("#brandHead").style.display = any ? "block" : "none";
  const box = $("#brandShop");
  if(!any){ box.innerHTML = ""; return; }
  box.innerHTML = "";
  for(const k of PERKS){
    const lvl = S.perks[k.id] || 0;
    const maxed = lvl >= k.max;
    const b = document.createElement("button");
    b.className = "up";
    b.dataset.id = k.id;
    b.dataset.cost = maxed ? 0 : perkCost(k);
    b.dataset.max = maxed ? "1" : "0";
    b.disabled = maxed || S.brand < perkCost(k);
    b.innerHTML = `${k.name}${lvl ? " ×" + lvl : ""}
      <small>${k.desc}</small><span class="cost">${maxed ? "MAX" : perkCost(k) + " brand"}</span>`;
    if(!maxed){
      wire(b, () => buyPerk(k));
    }
    box.appendChild(b);
  }
  brandSig = S.brand + ":" + JSON.stringify(S.perks);
}

function crush(){
  const gain = P.click * S.mult;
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
    for(const k in S.owned) S.owned[k] = Math.min(S.owned[k], MAXLVL);
    if(!isFinite(S.cash)) S.cash = 1e12;
    if(!isFinite(S.brand)) S.brand = 1e6;
    if(!isFinite(S.total)) S.total = 1e9;
    (d.seen || []).forEach(x => seen.add(x));
    recalc(); checkPhase(); renderShop(); paintStats();
  }catch(e){}
}

wire($("#crush"), crush);
$("#prestige").onclick = () => {
  if(S.total < 1e6) return;
  const gain = Math.max(1, Math.floor(Math.sqrt(S.total / 1e6)
    * (1 + 0.25 * (S.perks.recog || 0))));
  S.brand += gain;
  S.mult += 0.1;
  S.cash = 0; S.total = 0; S.clicks = 0; S.phase = 0; S.owned = {};
  if(S.perks.head) S.owned.kid = S.perks.head;
  seen.clear();
  recalc();
  line(`rebrand. +${gain} brand. the bench starts ${Math.round((S.mult-1)*100)}% warmer.`, true);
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
