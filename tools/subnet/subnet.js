const $ = s => document.querySelector(s);

const toInt = a => ((a[0]<<24)|(a[1]<<16)|(a[2]<<8)|a[3]) >>> 0;
const toIP = n => [n>>>24, (n>>16)&255, (n>>8)&255, n&255].join(".");

function parseIP(s){
  const p = s.trim().split(".");
  if(p.length !== 4) return null;
  const a = p.map(Number);
  if(a.some(x => !Number.isInteger(x) || x < 0 || x > 255)) return null;
  return a;
}

function binary(n, prefix){
  const bits = n.toString(2).padStart(32, "0");
  let out = "";
  for(let i = 0; i < 32; i++){
    if(i && i % 8 === 0) out += ".";
    out += i < prefix ? `<b>${bits[i]}</b>` : `<i>${bits[i]}</i>`;
  }
  return out;
}

function calc(){
  const raw = $("#cidr").value.trim();
  const out = $("#out");
  out.innerHTML = "";

  const [ipPart, pPart] = raw.split("/");
  const ip = parseIP(ipPart || "");
  const prefix = pPart === undefined ? 24 : Number(pPart);

  if(!ip || !Number.isInteger(prefix) || prefix < 0 || prefix > 32){
    out.innerHTML = `<p class="err">need something like 192.168.1.0/24</p>`;
    return;
  }

  const addr = toInt(ip);
  const mask = prefix === 0 ? 0 : (0xFFFFFFFF << (32 - prefix)) >>> 0;
  const net = (addr & mask) >>> 0;
  const bcast = (net | (~mask >>> 0)) >>> 0;
  const usable = prefix >= 31 ? (prefix === 32 ? 1 : 2) : Math.max((bcast - net - 1), 0);
  const first = prefix >= 31 ? net : net + 1;
  const last = prefix >= 31 ? bcast : bcast - 1;

  const isPrivate = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(toIP(net));

  const rows = [
    ["Network", toIP(net)],
    ["Broadcast", toIP(bcast)],
    ["Mask", toIP(mask)],
    ["First host", prefix === 32 ? toIP(net) : toIP(first)],
    ["Last host", prefix === 32 ? toIP(net) : toIP(last)],
    ["Usable hosts", usable.toLocaleString()],
    ["Scope", isPrivate ? "private" : "public"],
  ];

  out.innerHTML = `<div class="bin">${binary(addr, prefix)}</div>
    <table>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("")}</table>`;
}

$("#calc").addEventListener("click", calc);
$("#cidr").addEventListener("keydown", e => { if(e.key === "Enter") calc(); });
calc();
