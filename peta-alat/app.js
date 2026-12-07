const PREFIX = "/media/trfth/Data Penting/";
let FILES = [], FILTER = "all", Q = "", SORT = "rel", SHOWN = 0;
const PAGE = 200;

const TYPES = {
  doc: ["pdf","doc","docx","xls","xlsx","ppt","pptx","txt","rtf","odt","csv","md","json"],
  img: ["jpg","jpeg","png","webp","gif","bmp","jfif","svg","heic"],
  vid: ["mp4","mkv","avi","mov","wmv","3gp","flv","webm"],
  code: ["py","js","jsx","ts","tsx","c","h","cpp","hpp","ino","s","ld","html","css","sh","java","kt","php","sql"]
};
const KIND = {doc:"doc", img:"img", vid:"vid", code:"code", other:"file"};

function size(b){
  const u=["B","KB","MB","GB","TB"]; let i=0;
  while(b>=1024 && i<u.length-1){b/=1024;i++;}
  return (i<2? b.toFixed(0): b.toFixed(1))+" "+u[i];
}
function fdate(s){ return new Date(s*1000).toLocaleDateString("id-ID",{day:"2-digit",month:"short",year:"numeric"}); }
function typeOf(ext){ for(const k in TYPES) if(TYPES[k].includes(ext)) return k; return "other"; }

function hl(path){
  if(!Q) return esc(path);
  const i = path.toLowerCase().indexOf(Q.toLowerCase());
  if(i < 0) return esc(path);
  return esc(path.slice(0,i)) + "<mark>" + esc(path.slice(i, i+Q.length)) + "</mark>" + esc(path.slice(i+Q.length));
}
function esc(s){ return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }

function match(f, q){
  if(!q) return true;
  const p = f[0].toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every(t => p.includes(t));
}

function rowHTML(f){
  const t = typeOf(f[3]);
  return `<li class="row" data-p="${esc(f[0])}">
    <span class="tag ${t}">${f[3].replace(".","")||"file"}</span>
    <span class="path">${hl(f[0])}</span>
    <span class="num">${size(f[1])}</span>
    <span class="num dim">${fdate(f[2])}</span>
  </li>`;
}

function render(){
  const box = document.getElementById("results");
  const q = Q.trim();
  let list = FILES.filter(f => (FILTER === "all" || typeOf(f[3]) === FILTER) && match(f, q));
  if(SORT === "new") list.sort((a,b)=>b[2]-a[2]);
  else if(SORT === "big") list.sort((a,b)=>b[1]-a[1]);
  else if(SORT === "name") list.sort((a,b)=>a[0].localeCompare(b[0]));
  else if(q) list.sort((a,b)=> a[0].toLowerCase().indexOf(q.toLowerCase()) - b[0].toLowerCase().indexOf(q.toLowerCase()));

  const meta = document.getElementById("meta");
  meta.textContent = list.length.toLocaleString("id-ID") + " hasil" + (q ? " · “"+q+"”" : "") + (FILTER!=="all" ? " · "+FILTER : "");
  SHOWN = Math.min(PAGE, list.length);
  box.innerHTML = list.slice(0, SHOWN).map(rowHTML).join("");
  document.getElementById("more").hidden = list.length <= SHOWN;
  window._list = list;
}

function appendMore(){
  const list = window._list || [], box = document.getElementById("results");
  const next = Math.min(SHOWN + PAGE, list.length);
  box.insertAdjacentHTML("beforeend", list.slice(SHOWN, next).map(rowHTML).join(""));
  SHOWN = next;
  document.getElementById("more").hidden = list.length <= SHOWN;
}

function toast(msg){
  const t = document.getElementById("toast");
  t.textContent = msg; t.classList.add("on");
  clearTimeout(window._tt); window._tt = setTimeout(()=>t.classList.remove("on"), 2400);
}

function setQuery(v){
  const q = document.getElementById("q");
  q.value = v; Q = v; render();
  q.scrollIntoView({behavior:"smooth", block:"center"});
}

const CARDS = [
  {k:"Berkas klaim", h:"PMB — klaim PCARE", n:"2.249 file · 2,3 GB",
   d:"Berkas klaim per bulan 2020–2026: ANC, INC, PNC, pra rujukan, bundel PDF bulanan, template checklist & SPTJM.",
   p:"PMB/PCARE KLAIM/<TAHUN>/<BULAN>/", q:"PMB/PCARE KLAIM"},
  {k:"Klaim dipisah", h:"PCARE Desember 2025", n:"54 file · 110 MB",
   d:"Bundel klaim Desember 2025 yang sudah dipisah per pasien (ANC 34 file).",
   p:"PCARE DESEMBER 2025 PMB SRI RATNAWATI/", q:"PCARE DESEMBER 2025"},
  {k:"Foto & video", h:"flesdis", n:"12.485 file · 64,6 GB",
   d:"Arsip HP: foto/video Vivo & Infinix, WhatsApp Documents, LOST.DIR. 46 GB di subfolder FOTO.",
   p:"flesdis/", q:"flesdis"},
  {k:"Dokumen kerja", h:"Documents", n:"14.285 file · 954 MB",
   d:"Arduino (14 ribu file library), KAK INDAH, BLANGKO CAPIL, IMUNISASI, SK pelayanan.",
   p:"Documents/", q:"Documents"},
  {k:"Unduhan", h:"Downloads", n:"1.049 file · 2,4 GB",
   d:"Installer, berkas klaim PDF, gambar WhatsApp, runtime WebView2, tools flash.",
   p:"Downloads/", q:"Downloads"},
  {k:"Arsip lama", h:"direktory f", n:"11.099 file · 2,7 GB",
   d:"Arsip/duplikat: PMB lama, BERKAS (KTI, STR), DATA APOTIK, PKM. 4.780 grup duplikat melibatkan folder ini.",
   p:"direktory f/", q:"direktory f"},
  {k:"Proyek kode", h:"posyandu-app", n:"52.248 file · 5,2 GB",
   d:"Aplikasi React/Vite + node_modules. Tidak diindeks per file supaya pencarian tetap cepat.",
   p:"posyandu-app/", q:"posyandu-app"},
  {k:"Akar drive", h:"File di root", n:"10 file · 4,2 GB",
   d:"locales.zip (3,7 GB), installer SuaraCue, beberapa PDF.",
   p:"/", q:""}
];

function renderCards(){
  document.getElementById("cards").innerHTML = CARDS.map((c,i)=>
    `<button class="card" data-i="${i}">
       <span class="k">${c.k}</span>
       <span class="h">${c.h}</span>
       <span class="n">${c.n}</span>
       <span class="d">${c.d}</span>
       <span class="p">${c.p}</span>
     </button>`).join("");
  document.querySelectorAll(".card").forEach(b=>b.addEventListener("click",()=>{
    const c = CARDS[+b.dataset.i];
    FILTER = "all";
    document.querySelectorAll(".chip").forEach(x=>x.classList.toggle("on", x.dataset.t==="all"));
    setQuery(c.q);
  }));
}

function renderFindings(f){
  const el = document.getElementById("findings");
  const big = f.big.slice(0,10).map(x=>`<li>${size(x.s)} — ${esc(x.p)}</li>`).join("");
  const dups = (f.verified_examples||f.dup_top||[]).slice(0,8).map(g=>
    `<li><b>${g.n}×</b> ${esc(g.name)} <span class="dim">(${size(g.size)})</span><br><span class="dim">${g.paths.slice(0,2).map(esc).join("<br>")}</span></li>`).join("");
  el.innerHTML = `
   <details open><summary><b>${(f.true_groups??0).toLocaleString("id-ID")}</b> grup byte-identik (MD5) · ${(f.true_files??0).toLocaleString("id-ID")} file · hemat ${size(f.true_waste??0)}</summary>
     <p class="note">Kandidat = nama + ukuran sama (${(f.cand_groups??0).toLocaleString("id-ID")} grup). Setelah di-hash MD5: ${(f.true_groups??0).toLocaleString("id-ID")} grup benar-benar sama, ${(f.false_groups??0).toLocaleString("id-ID")} grup ternyata beda isi. ${(f.mirror_groups??0).toLocaleString("id-ID")} grup melibatkan salinan di <code>direktory f</code>.</p>
     <ul>${dups}</ul></details>
   <details><summary>${f.temp.length} file temp Office (~$…) — aman dihapus</summary><ul>${f.temp.slice(0,30).map(p=>`<li>${esc(p)}</li>`).join("")}</ul></details>
   <details><summary>${f.empty.length} folder kosong</summary><ul>${f.empty.slice(0,30).map(p=>`<li>${esc(p)||"/"}</li>`).join("")}</ul></details>
   <details><summary>10 file terbesar</summary><ul>${big}</ul></details>`;
}

function renderTree(node, depth){
  const label = node.p === "" ? "Data Penting" : node.n;
  const kids = node.c.slice(0,200).map(c=>renderTree(c, depth+1)).join("");
  return `<details${depth<1?" open":""}><summary><span class="lnk" data-p="${esc(node.p)}">${esc(label)}</span><span class="sz">${node.f.toLocaleString("id-ID")} file · ${size(node.s)}</span></summary>${kids}</details>`;
}

function init(){
  const q = document.getElementById("q");
  q.addEventListener("input", e=>{ Q = e.target.value; clearTimeout(window._t); window._t = setTimeout(render, 110); });
  document.getElementById("sort").addEventListener("change", e=>{ SORT = e.target.value; render(); });
  document.querySelectorAll(".chip").forEach(c=>c.addEventListener("click",()=>{
    document.querySelectorAll(".chip").forEach(x=>x.classList.remove("on"));
    c.classList.add("on"); FILTER = c.dataset.t; render();
  }));
  document.getElementById("more").addEventListener("click", appendMore);
  document.getElementById("results").addEventListener("click", e=>{
    const li = e.target.closest(".row"); if(!li) return;
    const full = PREFIX + li.dataset.p;
    navigator.clipboard?.writeText(full).then(()=>toast("path disalin")).catch(()=>toast(full));
  });
  document.getElementById("tree").addEventListener("click", e=>{
    const s = e.target.closest(".lnk"); if(!s) return;
    setQuery(s.dataset.p);
  });

  Promise.all([
    fetch("../peta-data/files.json").then(r=>r.json()),
    fetch("../peta-data/findings.json").then(r=>r.json()),
    fetch("../peta-data/tree.json").then(r=>r.json())
  ]).then(([files, findings, tree])=>{
    FILES = files;
    const s = document.getElementById("sFiles"); if(s) s.textContent = files.length.toLocaleString("id-ID");
    renderCards(); renderFindings(findings); render();
    document.getElementById("tree").innerHTML = renderTree(tree, 0);
  }).catch(err=>{
    document.getElementById("meta").textContent = "gagal memuat indeks: " + err.message;
  });
}
document.addEventListener("DOMContentLoaded", init);
