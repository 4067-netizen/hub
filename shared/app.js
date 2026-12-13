const TOOLS = [
  { slug:"breakout", name:"Breakout", status:"live", src:"tools/breakout/index.html",
    blurb:"Paddle, ball, bricks. Built to feel good." },
  { slug:"scan", name:"Scanner", status:"live", src:"tools/scan/index.html", tall:true,
    blurb:"Probe any host, or run a real nmap against it." },
  { slug:"subnet", name:"Subnet", status:"live", src:"tools/subnet/index.html", tall:true,
    blurb:"Work out a range before you scan it." },
  { slug:"codec", name:"Codec", status:"live", src:"tools/codec/index.html", tall:true,
    blurb:"Base64, hex, hashes, passwords. All local." },
  { slug:"contrast", name:"Contrast", status:"live", src:"tools/contrast/index.html", tall:true,
    blurb:"Check a colour pair against WCAG minimums." },
  { slug:"meta", name:"Metadata", status:"live", src:"tools/meta/index.html", tall:true,
    blurb:"See and strip the GPS and device data in a photo." },
  { slug:"cans", name:"Cans", status:"live", src:"tools/cans/index.html", tall:true,
    blurb:"An idle game about empty cans. It gets out of hand." },
  { slug:"ai", name:"Tiny net", status:"live", src:"tools/ai/index.html", tall:true,
    blurb:"Train a character model in the tab. Real backprop." },
  { slug:"big", name:"Big net", status:"live", src:"tools/big/index.html", tall:true,
    blurb:"Run a pretrained model locally. No training, no server." },
  { slug:"onion", name:"Onion", status:"live", src:"tools/onion/index.html", tall:true,
    blurb:"Three-hop routing, one encryption layer per hop." },
];

const view = document.getElementById("view");
const nav  = document.getElementById("nav");

function home(){
  return `
    <h1>Small tools.<br>Built properly.</h1>
    <p class="lede">Everything here runs in the browser. No accounts, no tracking, no build step.</p>
    <div class="grid">
      ${TOOLS.map(t => `
        <a class="card" href="#/t/${t.slug}">
          <span class="chip ${t.status}">${t.status}</span>
          <h2>${t.name}</h2>
          <p>${t.blurb}</p>
        </a>`).join("")}
    </div>`;
}

function tool(slug){
  const t = TOOLS.find(x => x.slug === slug);
  if (!t) return notFound();
  const body = t.src
    ? `<iframe class="stage${t.tall ? " tall" : ""}" src="${t.src}"
         title="${t.name}" allow="fullscreen"></iframe>`
    : `<div class="panel">Not built yet. This is where it goes.</div>`;
  return `
    <a class="back" href="#/">← ALL TOOLS</a>
    <h1>${t.name}</h1>
    <p class="lede">${t.blurb}</p>
    ${body}`;
}

function about(){
  return `
    <a class="back" href="#/">← ALL TOOLS</a>
    <h1>About</h1>
    <p class="lede">A bench for small tools. Everything is static files and runs in the
      tab — nothing is stored, nothing is tracked.</p>
    <div class="panel">
      <p>Built to learn the parts that are usually hidden: physics that feels right,
      encryption that actually wraps, and how far a browser can reach.</p>
      <p>Known limits: the scanner only sees services that speak web, needs a proxy
      for public hosts, and can't reach a local network from https.</p>
    </div>`;
}

function notFound(){
  return `<h1>404</h1><p class="lede">No tool here. Try one of these:</p>
    <div class="grid">
      ${TOOLS.map(t => `<a class="card" href="#/t/${t.slug}">
        <h2>${t.name}</h2><p>${t.blurb}</p></a>`).join("")}
    </div>`;
}

function route(){
  const hash = location.hash.replace(/^#\/?/, "");
  const parts = hash.split("/").filter(Boolean);

  if (parts[0] === "t" && parts[1]) view.innerHTML = tool(parts[1]);
  else if (!parts.length) view.innerHTML = home();
  else if (parts[0] === "about") view.innerHTML = about();
  else view.innerHTML = notFound();

  nav.innerHTML = `<a href="#/" ${!parts.length ? 'aria-current="page"' : ""}>Index</a>
    <a href="#/t/breakout" ${parts[1] === "breakout" ? 'aria-current="page"' : ""}>Breakout</a>
    <a href="#/about" ${parts[0] === "about" ? 'aria-current="page"' : ""}>About</a>`;
  window.scrollTo(0, 0);
}

document.getElementById("stamp").textContent =
  new Date().toISOString().slice(0, 10);

addEventListener("hashchange", route);
route();
