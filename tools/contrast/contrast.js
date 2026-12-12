const $ = s => document.querySelector(s);

const hexOk = v => /^#?[0-9a-f]{6}$/i.test(v.trim());
const norm = v => "#" + v.trim().replace("#", "").toLowerCase();

function lum(hex){
  const n = parseInt(norm(hex).slice(1), 16);
  const ch = [n >> 16 & 255, n >> 8 & 255, n & 255].map(c => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

function mark(el, pass){
  el.textContent = pass ? "pass" : "fail";
  el.className = pass ? "pass" : "fail";
}

function update(){
  const fg = $("#fgh").value, bg = $("#bgh").value;
  if(!hexOk(fg) || !hexOk(bg)) return;

  const a = lum(fg), b = lum(bg);
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

  $("#prev").style.background = norm(bg);
  $("#prev").style.color = norm(fg);
  $("#ratio").innerHTML = ratio.toFixed(2) + " <small>: 1</small>";

  mark($("#n-aa"), ratio >= 4.5);
  mark($("#n-aaa"), ratio >= 7);
  mark($("#l-aa"), ratio >= 3);
  mark($("#l-aaa"), ratio >= 4.5);
}

function bind(textId, colorId){
  $(textId).addEventListener("input", () => {
    if(hexOk($(textId).value)) $(colorId).value = norm($(textId).value);
    update();
  });
  $(colorId).addEventListener("input", () => {
    $(textId).value = $(colorId).value;
    update();
  });
}

bind("#fgh", "#fg");
bind("#bgh", "#bg");
update();
