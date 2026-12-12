const $ = s => document.querySelector(s);
const NAMES = {
  0x010F:"Camera make", 0x0110:"Camera model", 0x0112:"Orientation",
  0x0132:"Modified", 0x9003:"Taken", 0x0131:"Software", 0x010E:"Description",
  0x1:"Lat ref", 0x2:"Latitude", 0x3:"Lon ref", 0x4:"Longitude",
  0x6:"Altitude", 0x7:"GPS time", 0x1D:"Date stamp",
};

const rd16 = (u,o,le) => le ? u[o] | (u[o+1]<<8) : (u[o]<<8) | u[o+1];
const rd32 = (u,o,le) => le
  ? (u[o] | (u[o+1]<<8) | (u[o+2]<<16) | (u[o+3]<<24)) >>> 0
  : ((u[o]<<24) | (u[o+1]<<16) | (u[o+2]<<8) | u[o+3]) >>> 0;

function findExif(u){
  if(u[0] !== 0xFF || u[1] !== 0xD8) return null;
  let i = 2;
  while(i < u.length - 12){
    if(u[i] !== 0xFF){ i++; continue; }
    const m = u[i+1];
    if(m === 0xDA) return null;
    if(m === 0xE1 && u[i+4] === 0x45 && u[i+5] === 0x78 && u[i+6] === 0x69)
      return i + 10;
    i += 2 + ((u[i+2] << 8) | u[i+3]);
  }
  return null;
}

function readIfd(u, t, off, le, out, depth){
  if(depth > 3 || t + off + 2 > u.length) return;
  const n = rd16(u, t + off, le);
  for(let i = 0; i < n; i++){
    const e = t + off + 2 + i * 12;
    if(e + 12 > u.length) return;
    const tag = rd16(u, e, le), type = rd16(u, e + 2, le), count = rd32(u, e + 4, le);
    const vp = e + 8;

    if(tag === 0x8769 || tag === 0x8825){
      readIfd(u, t, rd32(u, vp, le), le, out, depth + 1);
      continue;
    }
    if(!NAMES[tag]) continue;

    if(type === 2){
      const ptr = count > 4 ? t + rd32(u, vp, le) : vp;
      let s = "";
      for(let k = 0; k < count && ptr + k < u.length; k++){
        const c = u[ptr + k];
        if(!c) break;
        s += String.fromCharCode(c);
      }
      if(s.trim()) out.push([NAMES[tag], s.trim()]);
    } else if(type === 5 && count <= 3){
      const ptr = t + rd32(u, vp, le);
      const v = [];
      for(let k = 0; k < count; k++){
        const num = rd32(u, ptr + k*8, le), den = rd32(u, ptr + k*8 + 4, le);
        v.push(den ? num / den : 0);
      }
      out.push([NAMES[tag], v]);
    } else if(type === 3 && count === 1){
      out.push([NAMES[tag], rd16(u, vp, le)]);
    }
  }
}

function readTags(buf){
  const u = new Uint8Array(buf);
  const t = findExif(u);
  if(t === null) return [];
  if(u[t] !== 0x49 && u[t] !== 0x4D) return [];
  const le = u[t] === 0x49;
  const out = [];
  readIfd(u, t, rd32(u, t + 4, le), le, out, 0);
  return out;
}

function dms(v){
  if(!Array.isArray(v)) return null;
  return v[0] + (v[1] || 0)/60 + (v[2] || 0)/3600;
}

const kb = n => (n / 1024).toFixed(1) + " KB";

async function handle(file){
  const res = $("#result");
  res.innerHTML = `<p class="warn">reading…</p>`;

  const buf = await file.arrayBuffer();
  let tags = [];
  try{ tags = readTags(buf); }catch(e){ tags = []; }

  const latRef = tags.find(t => t[0] === "Lat ref")?.[1];
  const lonRef = tags.find(t => t[0] === "Lon ref")?.[1];
  const lat = dms(tags.find(t => t[0] === "Latitude")?.[1]);
  const lon = dms(tags.find(t => t[0] === "Longitude")?.[1]);

  let map = "";
  if(lat != null && lon != null){
    const la = latRef === "S" ? -lat : lat;
    const lo = lonRef === "W" ? -lon : lon;
    map = `<tr><td>Map</td><td><a class="map" target="_blank" rel="noopener"
      href="https://www.openstreetmap.org/?mlat=${la}&mlon=${lo}#map=17/${la}/${lo}">
      ${la.toFixed(5)}, ${lo.toFixed(5)}</a></td></tr>`;
  }

  const shown = tags.filter(t => !["Latitude","Longitude"].includes(t[0]))
    .map(([k, v]) => `<tr><td>${k}</td><td>${Array.isArray(v)
      ? v.map(x => x.toFixed(4)).join(", ") : v}</td></tr>`).join("");

  res.innerHTML = `
    <p class="${tags.length ? "warn" : ""}">
      ${tags.length ? tags.length + " metadata fields found" : "no readable metadata"}
      — ${kb(file.size)}</p>
    ${tags.length ? `<table>${map}${shown}</table>` : ""}
    <div class="row"><button id="clean">Download clean copy</button></div>
    <p class="warn" id="note"></p>
    <img id="prev" alt="preview">`;

  const url = URL.createObjectURL(file);
  $("#prev").src = url;

  $("#clean").addEventListener("click", () => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0);
      c.toBlob(blob => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = file.name.replace(/\.\w+$/, "") + "-clean.jpg";
        a.click();
        $("#note").textContent =
          `re-encoded: ${kb(blob.size)} vs ${kb(file.size)}. Quality is recompressed, metadata is gone.`;
      }, "image/jpeg", 0.92);
    };
    img.onerror = () => { $("#note").textContent = "this format won't decode in the browser"; };
    img.src = url;
  });
}

$("#drop").addEventListener("click", () => $("#file").click());
$("#file").addEventListener("change", e => { if(e.target.files[0]) handle(e.target.files[0]); });
$("#drop").addEventListener("dragover", e => { e.preventDefault(); $("#drop").classList.add("over"); });
$("#drop").addEventListener("dragleave", () => $("#drop").classList.remove("over"));
$("#drop").addEventListener("drop", e => {
  e.preventDefault();
  $("#drop").classList.remove("over");
  if(e.dataTransfer.files[0]) handle(e.dataTransfer.files[0]);
});
