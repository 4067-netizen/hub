const $ = s => document.querySelector(s);
let running = false, stopFlag = false, found = [], done = 0, total = 0;

$("#preset").addEventListener("change", e => { $("#ports").value = e.target.value; });

function setProgress(){
  $("#bar i").style.width = total ? (done / total * 100) + "%" : "0%";
  $("#meta").textContent = running
    ? `${done} / ${total} — ${found.length} open`
    : `${found.length} open`;
}

const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
async function probe(ip, port){
  const t0 = performance.now();
  const proxied = $("#proxy").checked && !PRIVATE.test(ip);
  const url = proxied
    ? "https://api.allorigins.win/raw?url=" + encodeURIComponent(`http://${ip}:${port}/`)
    : `http://${ip}:${port}/`;
  try{
    await fetch(url, {
      mode:"no-cors", cache:"no-store",
      signal: AbortSignal.timeout(proxied ? 9000 : 1400)
    });
    return Math.round(performance.now() - t0);
  }catch(e){ return null; }
}

const keyOf = (ip, port) => `${ip}:${port}`;
function history(t){
  try{ return JSON.parse(localStorage.getItem("scan.h:" + t) || "[]"); }
  catch(e){ return []; }
}

function render(prev){
  const seen = new Set(prev), out = $("#out");
  if(!found.length){
    out.innerHTML = `<tr><td colspan="3" class="empty">nothing yet</td></tr>`;
    return;
  }
  out.innerHTML = found.map(r => {
    const isNew = prev.length && !seen.has(keyOf(r.ip, r.port));
    return `<tr><td>${r.ip}</td><td class="port">${r.port}${
      isNew ? '<span class="new">NEW</span>' : ''}</td><td>${r.ms}ms</td></tr>`;
  }).join("");
}

function expand(raw){
  const v = raw.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if(v.includes("/")){
    const [base, bits] = v.split("/"), o = base.split(".").map(Number);
    if(o.length !== 4) return [base];
    const cidr = Math.min(Math.max(+bits || 32, 24), 32);
    const size = 1 << (32 - cidr);
    const start = ((o[0]<<24)|(o[1]<<16)|(o[2]<<8)|o[3]) & (size === 256 ? 0xFFFFFF00 : ~((size-1)>>>0));
    const out = [];
    for(let i = 0; i < Math.min(size, 256); i++){
      const n = (start + i) >>> 0;
      out.push(`${n>>>24}.${(n>>16)&255}.${(n>>8)&255}.${n&255}`);
    }
    return out;
  }
  return [v];
}

async function runWeb(){
  const target = $("#target").value.trim();
  const hosts = expand(target);
  const ports = $("#ports").value.split(",").map(p => +p.trim()).filter(p => p > 0 && p < 65536);
  if(!hosts[0] || !ports.length) return;

  const prev = history(target);
  $("#raw").hidden = true;
  running = true; stopFlag = false; found = []; done = 0;
  total = hosts.length * ports.length;
  $("#go").disabled = $("#shodan").disabled = $("#nmap").disabled = true;
  $("#stop").disabled = false;
  render([]); setProgress();

  let i = 0;
  const worker = async () => {
    while(i < hosts.length && !stopFlag){
      const host = hosts[i++];
      for(const port of ports){
        if(stopFlag) break;
        const ms = await probe(host, port);
        if(ms !== null) found.push({ip: host, port, ms});
        done++; setProgress(); render(prev);
      }
    }
  };
  await Promise.all(Array.from({length: $("#proxy").checked ? 6 : 24}, worker));

  localStorage.setItem("scan.h:" + target, JSON.stringify(found.map(r => keyOf(r.ip, r.port))));
  if(prev.length){
    const added = found.filter(r => !prev.includes(keyOf(r.ip, r.port))).length;
    $("#meta").textContent = `${found.length} open — ${added} new since last scan`;
  }
  running = false;
  $("#go").disabled = $("#shodan").disabled = $("#nmap").disabled = false;
  $("#stop").disabled = true;
}

async function resolve(host){
  if(/^\d+\.\d+\.\d+\.\d+$/.test(host)) return host;
  try{
    const r = await fetch("https://dns.google/resolve?name=" + encodeURIComponent(host) + "&type=A");
    const j = await r.json();
    return (j.Answer || []).find(a => a.type === 1)?.data || null;
  }catch(e){ return null; }
}

async function runShodan(){
  const host = $("#target").value.trim().replace(/^https?:\/\//, "").split("/")[0];
  if(!host) return;
  const out = $("#shodanOut");
  $("#raw").hidden = true;
  out.innerHTML = `<p class="empty">resolving…</p>`;
  $("#meta").textContent = "passive lookup";
  const ip = await resolve(host);
  if(!ip){ out.innerHTML = `<p class="empty">couldn't resolve that host</p>`; return; }
  try{
    const r = await fetch("https://internetdb.shodan.io/" + ip);
    if(r.status === 404){
      out.innerHTML = `<p class="empty">nothing known about ${ip}</p>`;
      $("#meta").textContent = "no data"; return;
    }
    const j = await r.json();
    const ports = j.ports || [], hosts = j.hostnames || [], tags = j.tags || [], vulns = j.vulns || [];
    out.innerHTML = `<p class="empty">${ip} — ${ports.length} ports in Shodan's data</p>
      <div class="chips">${ports.map(p => `<span>${p}</span>`).join("") || "<span>none</span>"}</div>
      ${hosts.length ? `<div class="chips">${hosts.map(h => `<span>${h}</span>`).join("")}</div>` : ""}
      ${tags.length ? `<div class="chips">${tags.map(t => `<span>${t}</span>`).join("")}</div>` : ""}
      ${vulns.length ? `<div class="chips">${vulns.slice(0,20).map(v => `<span class="v">${v}</span>`).join("")}</div>` : ""}`;
    $("#meta").textContent = `${ip} — ${ports.length} ports, ${vulns.length} CVEs`;
  }catch(e){
    out.innerHTML = `<p class="empty">lookup failed or blocked</p>`;
    $("#meta").textContent = "failed";
  }
}

async function runNmap(){
  const host = $("#target").value.trim().replace(/^https?:\/\//, "").split("/")[0];
  if(!host) return;
  const raw = $("#raw");
  raw.hidden = false; raw.textContent = "running…";
  $("#meta").textContent = "nmap against " + host;
  $("#nmap").disabled = true;
  try{
    const r = await fetch("https://api.hackertarget.com/nmap/?q=" + encodeURIComponent(host) + ($("#apikey").value ? "&apikey=" + $("#apikey").value : ""));
    const text = await r.text();
    raw.textContent = text;
    $("#meta").textContent = text.startsWith("error")
      ? "api error — wait a minute and retry" : "done";
  }catch(e){
    raw.textContent = "request blocked or offline";
    $("#meta").textContent = "failed";
  }
  $("#nmap").disabled = false;
}

$("#go").addEventListener("click", runWeb);
$("#shodan").addEventListener("click", runShodan);
$("#nmap").addEventListener("click", runNmap);
$("#stop").addEventListener("click", () => { stopFlag = true; });

$("#myip").addEventListener("click", async () => {
  try{
    const r = await fetch("https://api.ipify.org?format=json");
    const j = await r.json();
    $("#target").value = j.ip;
    $("#meta").textContent = "your public IP: " + j.ip;
  }catch(e){ $("#meta").textContent = "couldn't read your IP"; }
});

$("#export").addEventListener("click", () => {
  const csv = "host,port,latency\n" + found.map(r => `${r.ip},${r.port},${r.ms}`).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], {type:"text/csv"}));
  a.download = "scan.csv"; a.click();
});

const _k = localStorage.getItem("ht.key"); if(_k) $("#apikey").value = _k;
$("#apikey").addEventListener("input", e => localStorage.setItem("ht.key", e.target.value));
render([]);

async function runTcp(){
  const host = $("#target").value.trim().replace(/^https?:\/\//, "").split("/")[0];
  const port = (+$("#ports").value.split(",")[0]) || 80;
  if(!host) return;
  const raw = $("#raw");
  raw.hidden = false;
  raw.textContent = "checking " + host + ":" + port + " from 5 nodes…";
  $("#meta").textContent = "tcp check";
  try{
    const r = await fetch(
      `https://check-host.net/check-tcp?host=${encodeURIComponent(host + ":" + port)}&max_nodes=5`,
      {headers: {Accept: "application/json"}});
    const j = await r.json();
    if(!j.request_id) throw new Error("no request id");
    await new Promise(x => setTimeout(x, 4500));
    const r2 = await fetch(`https://check-host.net/check-result/${j.request_id}`,
      {headers: {Accept: "application/json"}});
    const res = await r2.json();
    raw.textContent = Object.entries(res).map(([node, val]) => {
      if(!val) return node + ": pending";
      const v = Array.isArray(val) ? val[0] : val;
      return node + ": " + (v && v.time !== undefined
        ? Math.round(v.time * 1000) + "ms open" : "closed or filtered");
    }).join("\n") || "no result";
    $("#meta").textContent = "tcp check done — " + host + ":" + port;
  }catch(e){
    raw.textContent = "check-host failed or blocked (" + e.message + ")";
    $("#meta").textContent = "failed";
  }
}

$("#tcp").addEventListener("click", runTcp);
