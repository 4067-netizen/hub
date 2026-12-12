const $ = s => document.querySelector(s);
const enc = new TextEncoder(), dec = new TextDecoder();

function bytesToB64(bytes){
  let s = "";
  for(let i = 0; i < bytes.length; i += 8192)
    s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}

const OPS = {
  b64e: t => bytesToB64(enc.encode(t)),
  b64d: t => dec.decode(Uint8Array.from(atob(t.trim()), c => c.charCodeAt(0))),
  hexe: t => [...enc.encode(t)].map(b => b.toString(16).padStart(2, "0")).join(""),
  hexd: t => dec.decode(new Uint8Array(t.trim().match(/.{1,2}/g).map(h => parseInt(h, 16)))),
  urle: t => encodeURIComponent(t),
  urld: t => decodeURIComponent(t),
};

function show(v){ $("#out").value = v; }

document.querySelectorAll("[data-op]").forEach(b => {
  b.addEventListener("click", () => {
    try{ show(OPS[b.dataset.op]($("#in").value)); }
    catch(e){ show("error: " + e.message); }
  });
});

$("#hash").addEventListener("click", async () => {
  try{
    const buf = await crypto.subtle.digest($("#alg").value, enc.encode($("#in").value));
    show([...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join(""));
  }catch(e){ show("error: " + e.message); }
});

function pick(set){
  const limit = 256 - (256 % set.length);
  const buf = new Uint8Array(1);
  while(true){
    crypto.getRandomValues(buf);
    if(buf[0] < limit) return set[buf[0] % set.length];
  }
}

$("#gen").addEventListener("click", () => {
  let set = "";
  if($("#cLower").checked) set += "abcdefghijkmnopqrstuvwxyz";
  if($("#cUpper").checked) set += "ABCDEFGHJKLMNPQRSTUVWXYZ";
  if($("#cDigit").checked) set += "23456789";
  if($("#cSym").checked) set += "!@#$%^&*-_=+?";
  if(!set){ show("pick at least one character set"); return; }

  const len = Math.min(Math.max(+$("#len").value || 20, 4), 64);
  let pw = "";
  for(let i = 0; i < len; i++) pw += pick(set);
  show(pw);
});

$("#copy").addEventListener("click", async () => {
  if(!$("#out").value) return;
  try{ await navigator.clipboard.writeText($("#out").value); }
  catch(e){ $("#out").select(); }
});
