const KEY = "wiki-knowledge-navigator:saved-articles";
const SETTINGS_KEY = "wiki-knowledge-navigator:settings";

function identity(item) { return item.key || `${item.lang || "ja"}:${item.title || ""}`; }
function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; }
  catch { return fallback; }
}
export function getSaved() {
  const items = readJson(KEY, readJson("knowledge-explorer:saved-articles", []));
  return Array.isArray(items) ? items : [];
}
export function isSaved(value) {
  const target = typeof value === "string" && value.includes(":") ? value : `ja:${value}`;
  return getSaved().some(item => identity(item) === target || item.title === value);
}
export function toggleSaved(article) {
  const items = getSaved(), id = identity(article);
  const exists = items.some(item => identity(item) === id);
  const next = exists ? items.filter(item => identity(item) !== id)
    : [{...article, key: id, savedAt: new Date().toISOString()}, ...items];
  try { localStorage.setItem(KEY, JSON.stringify(next)); }
  catch { throw new Error("ブラウザの保存領域が利用できません。プライベートモードや容量制限を確認してください。"); }
  return !exists;
}
export function getSettings() {
  const value = readJson(SETTINGS_KEY, readJson("knowledge-explorer:settings", {}));
  return value && typeof value === "object" ? value : {};
}
export function saveSettings(settings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }
  catch { throw new Error("設定をブラウザに保存できませんでした。"); }
}
