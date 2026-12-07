import {searchWikipedia, getArticleSummary, getArticleLinks, articleUrl} from "./wikipedia.js";
import {getSaved, isSaved, toggleSaved, getSettings, saveSettings} from "./storage.js";
import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {CSS2DRenderer, CSS2DObject} from "three/addons/renderers/CSS2DRenderer.js";

const $ = id => document.getElementById(id);
const views = {search: $("searchView"), library: $("libraryView"), assistant: $("assistantView")};
let graphNodes = [], scene, camera, renderer, labelRenderer, controls, raycaster, pointer;
let searchSequence = 0, selectedNode = null;
const modelDefaults = {openai: "gpt-4.1-mini", anthropic: "claude-3-5-haiku-latest", gemini: "gemini-2.5-flash"};

function showView(name) {
  Object.entries(views).forEach(([key, element]) => element.classList.toggle("hidden", key !== name));
  document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.view === name));
  if (name === "library") renderLibrary();
  if (name === "search") requestAnimationFrame(resizeGraph);
}
document.querySelectorAll(".nav-item").forEach(button => button.addEventListener("click", () => showView(button.dataset.view)));
function updateSavedCount() { $("savedCount").textContent = String(getSaved().length); }
function resizeGraph() {
  if (!renderer || !camera) return;
  const host = $("knowledgeGraph"), width = Math.max(host.clientWidth, 1), height = Math.max(host.clientHeight, 1);
  camera.aspect = width / height; camera.updateProjectionMatrix(); renderer.setSize(width, height);
  labelRenderer?.setSize(width, height);
}

function initGraph() {
  const host = $("knowledgeGraph");
  try {
    scene = new THREE.Scene(); scene.background = new THREE.Color(0x081321);
    camera = new THREE.PerspectiveCamera(55, Math.max(host.clientWidth, 1) / Math.max(host.clientHeight, 1), 0.1, 5000);
    camera.position.set(0, 360, 1050);
    renderer = new THREE.WebGLRenderer({antialias: true, alpha: false});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(host.clientWidth, host.clientHeight);
    host.append(renderer.domElement);
    labelRenderer = new CSS2DRenderer(); labelRenderer.setSize(host.clientWidth, host.clientHeight);
    labelRenderer.domElement.className = "graph-label-layer"; host.append(labelRenderer.domElement);
    controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true;
    controls.dampingFactor = 0.06; controls.minDistance = 180; controls.maxDistance = 2200;
    scene.add(new THREE.AmbientLight(0x9bb9d8, 1.8));
    const light = new THREE.PointLight(0x7abaff, 2, 2200); light.position.set(300, 500, 500); scene.add(light);
    const starGeometry = new THREE.BufferGeometry(), points = [];
    for (let i = 0; i < 650; i++) points.push((Math.random() - .5) * 2200, (Math.random() - .5) * 1500, (Math.random() - .5) * 2200);
    starGeometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    scene.add(new THREE.Points(starGeometry, new THREE.PointsMaterial({color: 0x52708f, size: 1.5, transparent: true, opacity: .5})));
    raycaster = new THREE.Raycaster(); pointer = new THREE.Vector2(); renderer.domElement.addEventListener("click", onGraphClick);
    $("graphReset").addEventListener("click", () => { camera.position.set(0, 360, 1050); controls.target.set(0, 0, 0); controls.update(); });
    $("graphZoomIn").addEventListener("click", () => { camera.position.multiplyScalar(.82); controls.update(); });
    $("graphZoomOut").addEventListener("click", () => { camera.position.multiplyScalar(1.22); controls.update(); });
    window.addEventListener("resize", resizeGraph);
    animate();
  } catch (error) {
    console.warn("3D表示を初期化できませんでした。簡易表示に切り替えます。", error);
    renderer = null;
    host.querySelectorAll("canvas, .graph-label-layer").forEach(element => element.remove());
    const fallback = document.createElement("div"); fallback.className = "graph-fallback";
    fallback.textContent = "この環境では3D表示を利用できません。下の検索結果一覧から記事を選んでください。";
    host.append(fallback); $("graphCount").textContent = "簡易表示";
    document.querySelectorAll(".graph-toolbar").forEach(element => element.classList.add("disabled"));
  }
}
function animate() {
  if (!renderer) return;
  requestAnimationFrame(animate); controls?.update(); renderer.render(scene, camera); labelRenderer?.render(scene, camera);
}
function disposeMaterial(material) { (Array.isArray(material) ? material : [material]).forEach(item => item?.dispose?.()); }
function clearGraph() {
  if (!scene) return;
  for (const object of [...scene.children]) {
    if (!object.userData?.graphObject) continue;
    scene.remove(object); object.geometry?.dispose(); disposeMaterial(object.material);
  }
  graphNodes = [];
}
function hashAngle(value) { let hash = 0; for (const char of value) hash = (hash * 31 + char.charCodeAt(0)) | 0; return Math.abs(hash) % 100000 / 100000 * Math.PI * 2; }
function positionFor(node, index) {
  if (node.level === 0) return new THREE.Vector3(0, 0, 0);
  const radius = [0, 245, 485, 730][node.level] || 730;
  const angle = hashAngle(node.key) + index * .19, y = ((index % 7) - 3) * radius * .105;
  const ring = Math.sqrt(Math.max(0, radius * radius - y * y));
  return new THREE.Vector3(Math.cos(angle) * ring, y, Math.sin(angle) * ring);
}
function addGraphNode(node, index) {
  const colors = [0xf5c66b, 0x6db8ed, 0x70d6b1, 0xb39af5];
  const radius = node.level === 0 ? 22 : node.level === 1 ? 13 : node.level === 2 ? 9 : 6;
  const color = colors[node.level] || 0x70d6b1;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 14),
    new THREE.MeshStandardMaterial({color, emissive: color, emissiveIntensity: .24, roughness: .35}));
  mesh.position.copy(positionFor(node, index)); mesh.userData = {graphObject: true, node}; scene.add(mesh); node.mesh = mesh;
  const element = document.createElement("div"); element.className = `graph-label level-${node.level}`;
  element.textContent = node.title; element.title = node.title;
  const label = new CSS2DObject(element); label.position.set(0, radius + 8, 0); mesh.add(label); node.label = element;
  graphNodes.push(node);
}
function addEdge(a, b) {
  if (!a?.mesh || !b?.mesh) return;
  const geometry = new THREE.BufferGeometry().setFromPoints([a.mesh.position, b.mesh.position]);
  const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({color: 0x52708d, transparent: true, opacity: .32}));
  line.userData.graphObject = true; scene.add(line);
}
function renderGraph(nodes, edges) {
  if (!renderer) return;
  clearGraph(); const byKey = new Map(nodes.map(node => [node.key, node]));
  nodes.forEach((node, index) => addGraphNode(node, index));
  edges.forEach(([from, to]) => addEdge(byKey.get(from), byKey.get(to)));
  camera.position.set(0, 390, 1150); controls.target.set(0, 0, 0); controls.update();
  $("graphCount").textContent = `${nodes.length} topics · ${edges.length} links`;
}
function onGraphClick(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(graphNodes.map(node => node.mesh));
  if (hits.length) selectNode(hits[0].object.userData.node);
}
async function selectNode(node) {
  selectedNode = node; document.querySelectorAll(".graph-label").forEach(element => element.classList.remove("selected"));
  node.label?.classList.add("selected"); $("nodeTitle").textContent = node.title;
  $("nodeMeta").textContent = `${node.lang?.toUpperCase() || "TOPIC"} · 第${node.level + 1}階層`;
  $("nodeSummary").textContent = node.level === 0 ? "検索の中心となるテーマです。周囲のノードから関連項目を探索できます。" : "記事概要を取得しています…";
  $("nodeLink").href = node.url || "#"; $("nodeLink").classList.toggle("disabled", !node.url || node.url === "#");
  $("nodeImage").hidden = true; $("nodePanel").classList.add("open");
  const selection = node;
  if (node.level !== 0) {
    try {
      const data = await getArticleSummary(node.title, node.lang || "ja");
      if (selectedNode !== selection) return;
      $("nodeSummary").textContent = data.extract || "概要はありません。";
      $("nodeLink").href = data.content_urls?.desktop?.page || node.url;
      if (data.thumbnail?.source) { $("nodeImage").src = data.thumbnail.source; $("nodeImage").hidden = false; }
    } catch { if (selectedNode === selection) $("nodeSummary").textContent = "概要を取得できませんでした。Wikipediaの原文を確認してください。"; }
  }
  const save = $("nodeSave"); save.textContent = isSaved(node.key) ? "保存済み" : "資料に保存";
  save.onclick = () => {
    try {
      const saved = toggleSaved({key: node.key, title: node.title, lang: node.lang, extract: $("nodeSummary").textContent, url: node.url});
      save.textContent = saved ? "保存済み" : "資料に保存"; updateSavedCount();
    } catch (error) { $("nodeSummary").textContent = error.message; }
  };
}

function createCard(article) {
  const card = document.createElement("article"); card.className = "result-card";
  const body = document.createElement("div"), title = document.createElement("h3"), excerpt = document.createElement("p"), link = document.createElement("a");
  title.textContent = article.title; excerpt.textContent = article.extract || article.snippet || "概要情報はありません。";
  link.href = article.url || articleUrl(article.title, article.lang || "ja"); link.target = "_blank"; link.rel = "noopener noreferrer";
  link.textContent = `${(article.lang || "ja").toUpperCase()} Wikipediaで原文を確認 ↗`; body.append(title, excerpt, link);
  const actions = document.createElement("div"); actions.className = "card-actions";
  const detail = document.createElement("button"); detail.className = "save-button"; detail.textContent = "詳細";
  detail.onclick = () => showArticle(article.title, article.lang || "ja");
  const key = article.key || `${article.lang || "ja"}:${article.title}`;
  const save = document.createElement("button"); save.className = `save-button ${isSaved(key) ? "saved" : ""}`;
  save.textContent = isSaved(key) ? "保存済み" : "保存";
  save.onclick = () => {
    try { const saved = toggleSaved({...article, key}); save.textContent = saved ? "保存済み" : "保存"; save.classList.toggle("saved", saved); updateSavedCount(); }
    catch (error) { alert(error.message); }
  };
  actions.append(detail, save); card.append(body, actions); return card;
}
async function showArticle(title, lang = "ja") {
  $("detailTitle").textContent = title; $("detailBody").textContent = "記事情報を取得しています…"; $("articleDialog").showModal();
  try {
    const data = await getArticleSummary(title, lang), body = $("detailBody"); body.replaceChildren();
    if (data.thumbnail?.source) { const image = document.createElement("img"); image.src = data.thumbnail.source; image.alt = title; image.className = "detail-image"; body.append(image); }
    const paragraph = document.createElement("p"); paragraph.className = "detail-extract"; paragraph.textContent = data.extract || "概要はありません。"; body.append(paragraph);
    const link = document.createElement("a"); link.className = "detail-link"; link.href = data.content_urls?.desktop?.page || articleUrl(title, lang);
    link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = "Wikipediaの原文を開く ↗"; body.append(link);
  } catch { $("detailBody").textContent = "記事詳細を取得できませんでした。ネットワーク接続を確認してください。"; }
}

async function expandSearchTerms(keyword) {
  const settings = getSettings(); if (!settings.workerUrl) return [];
  const prompt = `検索語「${keyword}」について、Wikipediaで関連記事を見つける検索語を最大5個提案してください。元の検索意図から逸れない同義語・上位概念・下位概念にしてください。JSONのみ: {"terms":["語1","term 2"]}`;
  try {
    const response = await fetch(`${settings.workerUrl}/api/ai`, {method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({provider: settings.provider || "openai", model: settings.model || modelDefaults[settings.provider || "openai"], prompt})});
    if (!response.ok) return [];
    const data = await response.json(), match = (data.text || "").match(/\{[\s\S]*\}/);
    if (!match) return [];
    const parsed = JSON.parse(match[0]);
    return Array.isArray(parsed.terms) ? [...new Set(parsed.terms.filter(term => typeof term === "string" && term.trim() && term.trim() !== keyword).map(term => term.trim()))].slice(0, 5) : [];
  } catch { return []; }
}
async function runSearch(keyword) {
  const sequence = ++searchSequence;
  $("resultMessage").textContent = `「${keyword}」を検索しています…`;
  $("resultCount").textContent = ""; $("results").replaceChildren(); $("graphLoading").hidden = false;
  try {
    const languages = [...document.querySelectorAll('input[name="wikiLang"]:checked')].map(input => input.value);
    const langs = languages.length ? languages : ["ja"];
    const terms = await expandSearchTerms(keyword); if (sequence !== searchSequence) return;
    const searches = await Promise.all([keyword, ...terms].map(term => searchWikipedia(term, term === keyword ? 8 : 3, langs).catch(() => [])));
    if (sequence !== searchSequence) return;
    const hits = searches.flat(), unique = [...new Map(hits.map(item => [item.key, item])).values()].slice(0, 12);
    if (!unique.length) {
      $("resultMessage").textContent = "記事が見つかりませんでした。検索語や言語設定、ネットワーク接続を確認してください。";
      $("graphCount").textContent = "0 topics"; clearGraph(); $("graphLoading").hidden = true; return;
    }
    const root = {key: `root:${keyword}`, title: keyword, level: 0, lang: langs[0], url: "#"};
    const nodes = [root], edges = [];
    const first = await Promise.all(unique.map(async hit => {
      let summary = {}; try { summary = await getArticleSummary(hit.title, hit.lang); } catch {}
      return {...hit, ...summary, title: hit.title, level: 1, parent: root.key};
    }));
    if (sequence !== searchSequence) return;
    first.forEach(node => { nodes.push(node); edges.push([root.key, node.key]); });
    const level2Parents = first.slice(0, Math.min(6, first.length));
    const level2Groups = await Promise.all(level2Parents.map(async parent => ({parent,
      links: await getArticleLinks(parent.title, parent.lang, 6).catch(() => [])})));
    if (sequence !== searchSequence) return;
    const level2 = [];
    for (const group of level2Groups) for (const link of group.links) {
      if (nodes.some(node => node.key === link.key)) continue;
      const node = {...link, level: 2, parent: group.parent.key}; nodes.push(node); level2.push(node); edges.push([group.parent.key, node.key]);
    }
    const level3Parents = level2.slice(0, Math.min(8, level2.length));
    const level3Groups = await Promise.all(level3Parents.map(async parent => ({parent,
      links: await getArticleLinks(parent.title, parent.lang, 4).catch(() => [])})));
    if (sequence !== searchSequence) return;
    for (const group of level3Groups) for (const link of group.links) {
      if (nodes.some(node => node.key === link.key)) continue;
      const node = {...link, level: 3, parent: group.parent.key}; nodes.push(node); edges.push([group.parent.key, node.key]);
    }
    first.forEach(item => $("results").append(createCard(item)));
    renderGraph(nodes, edges);
    $("resultMessage").textContent = `「${keyword}」に関連する記事を${terms.length ? "AIで検索語を拡張して" : ""}表示しています。ノードを選択すると概要を確認できます。`;
    $("resultCount").textContent = `${first.length}件の記事`;
  } catch (error) {
    if (sequence === searchSequence) { console.error(error); $("resultMessage").textContent = `検索に失敗しました: ${error.message}`; }
  } finally { if (sequence === searchSequence) $("graphLoading").hidden = true; }
}
function renderLibrary() {
  const target = $("libraryResults"); target.replaceChildren(); const items = getSaved();
  if (!items.length) { const empty = document.createElement("div"); empty.className = "empty"; empty.textContent = "保存した資料はまだありません。"; target.append(empty); return; }
  items.forEach(item => target.append(createCard(item)));
}

$("searchForm").addEventListener("submit", event => { event.preventDefault(); const query = $("searchInput").value.trim(); if (query) runSearch(query); });
document.querySelectorAll(".hint").forEach(button => button.addEventListener("click", () => { $("searchInput").value = button.dataset.query; runSearch(button.dataset.query); }));
function applySettings() {
  const settings = getSettings(); $("workerUrl").value = settings.workerUrl || "";
  $("defaultProvider").value = settings.provider || "openai"; $("aiProvider").value = settings.provider || "openai";
  $("aiModel").value = settings.model || modelDefaults[settings.provider || "openai"];
  $("connectionStatus").textContent = settings.workerUrl ? "AI接続先を設定済み" : "ローカル検索モード";
}
$("settingsButton").addEventListener("click", () => $("settingsDialog").showModal());
$("saveSettings").addEventListener("click", () => {
  try {
    const old = getSettings(), workerUrl = $("workerUrl").value.trim().replace(/\/$/, "");
    if (workerUrl && !/^https:\/\//i.test(workerUrl) && !/^http:\/\/localhost(?::\d+)?$/i.test(workerUrl)) throw new Error("Worker URLはhttps://から入力してください。");
    saveSettings({...old, workerUrl, provider: $("defaultProvider").value});
    $("settingsMessage").textContent = "設定を保存しました。"; applySettings();
  } catch (error) { $("settingsMessage").textContent = error.message; }
});
$("aiProvider").addEventListener("change", () => { $("aiModel").value = modelDefaults[$("aiProvider").value]; });
$("askAi").addEventListener("click", async () => {
  const settings = getSettings(), endpoint = settings.workerUrl, prompt = $("aiPrompt").value.trim();
  if (!endpoint) { $("aiStatus").textContent = "未設定"; $("aiAnswer").textContent = "設定からCloudflare WorkerのURLを登録してください。APIキーはWorker側に保管します。"; return; }
  if (!prompt) { $("aiStatus").textContent = "入力待ち"; $("aiAnswer").textContent = "調査したい内容を入力してください。"; return; }
  const button = $("askAi"); button.disabled = true; $("aiStatus").textContent = "AIに問い合わせ中…";
  try {
    const provider = $("aiProvider").value, model = $("aiModel").value.trim() || modelDefaults[provider];
    const response = await fetch(`${endpoint}/api/ai`, {method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({provider, model, prompt})});
    const data = await response.json(); if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
    $("aiAnswer").textContent = data.text || "回答がありません。"; $("aiStatus").textContent = `${data.provider} / ${data.model}`;
    saveSettings({...settings, provider, model});
  } catch (error) { $("aiStatus").textContent = "エラー"; $("aiAnswer").textContent = error.message; }
  finally { button.disabled = false; }
});

initGraph(); applySettings(); updateSavedCount(); runSearch("戦艦大和");
