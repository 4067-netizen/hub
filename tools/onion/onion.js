const $ = s => document.querySelector(s);
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

const HOPS = [
  { name:"YOU",    ip:"your address" },
  { name:"ENTRY",  ip:"relay 1" },
  { name:"MIDDLE", ip:"relay 2" },
  { name:"EXIT",   ip:"relay 3" },
  { name:"SITE",   ip:"destination" },
];

let busy = false;

function paint(){
  const chain = $("#chain");
  chain.innerHTML = HOPS.map((h,i)=>`
    <div class="hop" data-i="${i}">
      <b>${h.name}</b><span>${h.ip}</span>
      <div class="blob" id="blob${i}">—</div>
    </div>`).join("");
  if($("#evilExit").checked) chain.children[3].classList.add("hostile");
  if($("#evilEntry").checked) chain.children[1].classList.add("hostile");
}

function log(text, cls){
  const p = document.createElement("p");
  if(cls) p.className = cls;
  p.textContent = text;
  $("#log").appendChild(p);
  $("#log").scrollTop = $("#log").scrollHeight;
}

const wait = ms => new Promise(r => setTimeout(r, ms));
const newKey = () => crypto.subtle.generateKey({name:"AES-GCM",length:256}, false, ["encrypt","decrypt"]);

async function seal(key, data){
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({name:"AES-GCM",iv}, key, enc.encode(data));
  return { iv: b64(iv), ct: b64(ct) };
}

async function open(key, box){
  const pt = await crypto.subtle.decrypt({name:"AES-GCM",iv:un64(box.iv)}, key, un64(box.ct));
  return dec.decode(pt);
}

async function send(){
  if(busy) return;
  busy = true; $("#send").disabled = true;
  $("#log").innerHTML = "";
  paint();

  const dest = $("#dest").value.trim() || "example.com";
  const msg = $("#msg").value;
  const keys = [await newKey(), await newKey(), await newKey()];

  log("wrapping the packet three times", "dim");
  let layer = await seal(keys[2], JSON.stringify({ next:"SITE", dest, body:msg }));
  $("#blob3").textContent = layer.ct;
  await wait(400);

  layer = await seal(keys[1], JSON.stringify({ next:"EXIT", box:layer }));
  $("#blob2").textContent = layer.ct;
  await wait(400);

  layer = await seal(keys[0], JSON.stringify({ next:"MIDDLE", box:layer }));
  $("#blob1").textContent = layer.ct;
  await wait(400);

  log("packet handed to the entry node", "dim");

  for(let h = 1; h <= 3; h++){
    $("#chain").children[h].classList.add("on");
    const hostile = (h === 1 && $("#evilEntry").checked) || (h === 3 && $("#evilExit").checked);

    log(`${HOPS[h].name}: receives a sealed blob`, hostile ? "bad" : "");
    await wait(700);

    const inner = JSON.parse(await open(keys[h-1], layer));
    log(`${HOPS[h].name}: strips its layer → next is ${inner.next}`, hostile ? "bad" : "ok");

    if(hostile && h === 1) log("  it learns your address, but not the destination", "bad");
    if(hostile && h === 3){
      log("  it reads the plaintext: " + msg, "bad");
      log("  it learns the destination: " + dest, "bad");
    }

    layer = inner.box || inner;
    await wait(500);
    $("#chain").children[h].classList.remove("on");
  }

  $("#chain").children[4].classList.add("on");
  $("#blob4").textContent = msg;
  log("SITE: gets " + msg, "ok");
  log("reply travels the same three hops back", "dim");

  await wait(600);
  $("#chain").children[4].classList.remove("on");
  log("done — no single relay saw both who and what", "ok");
  busy = false; $("#send").disabled = false;
}

$("#send").addEventListener("click", send);
$("#clear").addEventListener("click", ()=>{
  $("#log").innerHTML = `<p class="dim">nothing sent yet</p>`;
  paint();
});
$("#evilExit").addEventListener("change", paint);
$("#evilEntry").addEventListener("change", paint);

paint();
