const API = {ja: "https://ja.wikipedia.org/w/api.php", en: "https://en.wikipedia.org/w/api.php"};
const REST = {ja: "https://ja.wikipedia.org/api/rest_v1/page/summary/", en: "https://en.wikipedia.org/api/rest_v1/page/summary/"};
const validLang = lang => lang === "en" ? "en" : "ja";

async function api(lang, params, signal) {
  const selectedLang = validLang(lang), url = new URL(API[selectedLang]);
  Object.entries({...params, format: "json", origin: "*"}).forEach(([key, value]) => url.searchParams.set(key, String(value)));
  const response = await fetch(url, {signal, headers: {Accept: "application/json"}});
  if (!response.ok) throw new Error(`Wikipedia API (${selectedLang}) ${response.status}`);
  const data = await response.json();
  if (data.error) throw new Error(data.error.info || "Wikipedia API error");
  return data;
}
function plainText(value = "") {
  const doc = new DOMParser().parseFromString(value, "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}
export async function searchWikipedia(keyword, limit = 8, languages = ["ja", "en"], signal) {
  const selected = [...new Set(languages.map(validLang))];
  const results = await Promise.all(selected.map(async lang => {
    try {
      const data = await api(lang, {action: "query", list: "search", srsearch: keyword,
        srlimit: String(Math.min(Math.max(limit, 1), 20)), srprop: "snippet|titlesnippet"}, signal);
      return (data?.query?.search || []).map((item, index) => ({title: item.title,
        snippet: plainText(item.snippet), lang, key: `${lang}:${item.title}`,
        url: articleUrl(item.title, lang), searchRank: index}));
    } catch (error) {
      if (error.name === "AbortError") throw error;
      console.warn(`${lang} Wikipedia検索をスキップしました:`, error);
      return [];
    }
  }));
  return results.flat();
}
export async function getArticleSummary(title, lang = "ja", signal) {
  const selectedLang = validLang(lang);
  const response = await fetch(`${REST[selectedLang]}${encodeURIComponent(title.replaceAll(" ", "_"))}`,
    {signal, headers: {Accept: "application/json"}});
  if (!response.ok) throw new Error(`記事情報を取得できません (${response.status})`);
  return response.json();
}
export async function getArticleLinks(title, lang = "ja", limit = 8, signal) {
  const data = await api(lang, {action: "query", prop: "links", titles: title,
    plnamespace: "0", pllimit: String(Math.min(Math.max(limit, 1), 20))}, signal);
  const page = Object.values(data?.query?.pages || {})[0];
  return (page?.links || []).map(item => ({title: item.title, lang: validLang(lang),
    key: `${validLang(lang)}:${item.title}`, url: articleUrl(item.title, lang)}));
}
export function articleUrl(title, lang = "ja") {
  const selectedLang = validLang(lang);
  return `https://${selectedLang}.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(" ", "_"))}`;
}
