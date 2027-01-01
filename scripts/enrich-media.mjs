import { lookup } from "node:dns/promises";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { getRegisteredTitleTranslation } from "./lib/title-translations.mjs";
import { identifyProductTitle } from "./lib/media-product-identity.mjs";

const DATA_ROOT = resolve("public/data");
const PUBLIC_ROOT = resolve("public");
const REPORT_PATH = resolve("artifacts/media-audit.json");
const MAX_HTML_BYTES = 3 * 1024 * 1024;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const TARGET_IMAGE_BYTES = 500 * 1024;
const USER_AGENT = "DailyGameBriefMediaBot/1.0 (+https://fallw1nd.github.io/daily-game-brief/)";
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY?.trim();
const args = new Set(process.argv.slice(2));

const hasArg = (name) => args.has(name) || [...args].some((arg) => arg.startsWith(name + "="));
const argValue = (name) => [...args].find((arg) => arg.startsWith(name + "="))?.slice(name.length + 1);

function isPrivateIp(address) {
  return /^(127\.|10\.|0\.|169\.254\.|192\.168\.|::1$|fc|fd|fe80)/i.test(address) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(address);
}

async function assertSafeHttps(input, lookupHost = lookup) {
  const url = new URL(input);
  if (url.protocol !== "https:") throw new Error("only HTTPS media is allowed");
  if (/^(localhost|.+\.local)$/i.test(url.hostname)) throw new Error("local host is not allowed");
  const addresses = await lookupHost(url.hostname, { all: true });
  if (addresses.some(({ address }) => isPrivateIp(address))) throw new Error("private network target is not allowed");
  return url;
}

async function fetchLimited(input, limit, accept, { fetcher = fetch, lookupHost = lookup } = {}) {
  let url = await assertSafeHttps(input, lookupHost);
  // One deadline covers the whole redirect chain and body, not each hop.
  const signal = AbortSignal.timeout(18_000);
  let response;
  for (let redirects = 0; redirects <= 5; redirects += 1) {
    response = await fetcher(url, {
      redirect: "manual",
      signal,
      headers: { Accept: accept, "User-Agent": USER_AGENT },
    });
    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    const location = response.headers.get("location");
    await response.body?.cancel();
    if (!location) throw new Error("redirect is missing a location");
    if (redirects === 5) throw new Error("too many redirects");
    url = await assertSafeHttps(new URL(location, url).href, lookupHost);
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`HTTP ${response.status}`);
  }
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > limit) {
    await response.body?.cancel();
    throw new Error(`response exceeds ${limit} bytes`);
  }
  const chunks = [];
  let size = 0;
  const reader = response.body?.getReader();
  if (reader) {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > limit) throw new Error(`response exceeds ${limit} bytes`);
        chunks.push(value);
      }
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }
  return { bytes: Buffer.concat(chunks, size), contentType: response.headers.get("content-type") || "", url: response.url || url.href };
}

function decodeEntities(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replace(/&#(?:x([0-9a-f]+)|(\d+));/gi, (entity, hex, dec) => {
      const code = Number.parseInt(hex || dec, hex ? 16 : 10);
      return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    })
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

function tagAttributes(tag) {
  const attrs = {};
  for (const match of tag.matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
    attrs[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attrs;
}

function playStationProductMetadata(html, pageUrl) {
  const page = new URL(pageUrl);
  const path = page.pathname.match(/^\/[^/]+\/(product|concept)\/([^/]+)\/?$/);
  if (page.hostname !== "store.playstation.com" || !path) return null;
  const products = [];
  for (const script of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (tagAttributes(script[1]).type !== "application/ld+json") continue;
    try {
      const parsed = JSON.parse(script[2]);
      const nodes = Array.isArray(parsed) ? parsed : [parsed, ...(parsed?.["@graph"] || [])];
      for (const node of nodes) {
        if (node?.["@type"] !== "Product" || typeof node.name !== "string") continue;
        // Product pages must identify the requested SKU, not an upsell edition.
        if (path[1] === "product" && node.sku !== decodeURIComponent(path[2])) continue;
        products.push(node);
      }
    } catch { /* Ignore malformed structured data; ordinary metadata remains available. */ }
  }
  if (products.length !== 1) return null;
  const product = products[0];
  let imageUrl = null;
  try {
    const image = new URL(product.image);
    if (image.protocol === "https:" && image.hostname === "image.api.playstation.com" && image.pathname !== "/") imageUrl = image.href;
  } catch { /* No usable product image. */ }
  return { title: product.name, imageUrl };
}

function extractMeta(html, pageUrl) {
  const values = new Map();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attrs = tagAttributes(tag);
    const key = (attrs.property || attrs.name || "").toLowerCase();
    if (key && attrs.content && !values.has(key)) values.set(key, attrs.content);
  }
  const pageHost = new URL(pageUrl).hostname.toLowerCase();
  const psnProduct = playStationProductMetadata(html, pageUrl);
  const isXboxProduct = /(^|\.)(xbox|microsoft)\.com$/.test(pageHost) && /\/games\/store\//.test(new URL(pageUrl).pathname);
  let xboxBoxArt = isXboxProduct
    ? (html.match(/<img\b[^>]*>/gi) || []).map(tagAttributes)
      .find(attrs => attrs["data-testid"] === "ProductDetailsHeaderBoxArt")?.src
    : null;
  if (xboxBoxArt) {
    const art = new URL(xboxBoxArt, pageUrl);
    if (art.hostname === "store-images.s-microsoft.com") {
      art.searchParams.set("w", "600");
      art.searchParams.set("h", "900");
      xboxBoxArt = art.href;
    }
  }
  const rawImage = xboxBoxArt || psnProduct?.imageUrl ||
    values.get("og:image:secure_url") || values.get("og:image") ||
    values.get("twitter:image") || values.get("twitter:image:src");
  const imageUrl = rawImage ? new URL(rawImage, pageUrl).href : null;
  const usableImageUrl = imageUrl && !/logo|avatar|favicon|icon[-_.]/i.test(imageUrl) ? imageUrl : null;
  const titleTag = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]
  ?.replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ")
            .trim() || "";
  const steamTitle = html.match(/<div\b[^>]*class=["'][^"']*\bapphub_AppName\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]
    ?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || "";
  const documentTitle = decodeEntities(titleTag);
  const openGraphTitle = values.get("og:title") || "";
  const twitterTitle = values.get("twitter:title") || "";
  return {
    imageUrl: usableImageUrl,
    alt: values.get("og:image:alt") || values.get("twitter:image:alt") || "",
    pageTitle: openGraphTitle || twitterTitle || documentTitle,
    productTitleMetadata: {
      playStationProductName: psnProduct?.title || "",
      steamAppName: decodeEntities(steamTitle),
      openGraphTitle,
      twitterTitle,
      documentTitle,
    },
    description: values.get("og:description") || values.get("twitter:description") || values.get("description") || "",
  };
}

function titleIdentityRecord(record) {
  const registered = getRegisteredTitleTranslation(record.title?.title_key, record.title?.title_en);
  return { ...record, titleAliases: registered?.titleEnAliases || [] };
}

async function openSourcePage(source, fetchPage = fetchLimited) {
  const result = await fetchPage(source.url, MAX_HTML_BYTES, "text/html,application/xhtml+xml;q=0.9");
  if (!/html|text/.test(result.contentType)) throw new Error(`not HTML (${result.contentType})`);
  return { ...result, meta: extractMeta(result.bytes.toString("utf8"), result.url) };
}

async function inspectCoverIdentity(source, record, fetchPage = fetchLimited) {
  const { meta, url } = await openSourcePage(source, fetchPage);
  return identifyProductTitle(titleIdentityRecord(record), meta.productTitleMetadata, url);
}

const displayTitle = (record) => record.title?.title_zh_cn || record.title?.title_en || record.id;
const sourceRank = (source) => source.kind === "primary" ? 0 : source.kind === "secondary" ? 1 : 2;
function normalizeSearchText(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLocaleLowerCase("zh-CN")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function permittedMatchTerm(record, term) {
  const normalized = normalizeSearchText(term);
  if (!normalized || [...normalized.replaceAll(" ", "")].length < 2) return false;
  const supplied = normalizeSearchText([
    record.title?.title_zh_cn,
    record.title?.title_en,
    record.headline,
  ].filter(Boolean).join(" "));
  return supplied.includes(normalized);
}

function isBlockedSearchHost(hostname, blockedHosts) {
  const host = hostname.toLowerCase();
  return [
    "google.com",
    "bing.com",
    "baidu.com",
    "search.brave.com",
    "pinterest.com",
    ...blockedHosts,
  ].some((blocked) => host === blocked || host.endsWith("." + blocked));
}

function deepSeekOutputText(response) {
  return (response.output || [])
    .filter((item) => item.type === "message")
    .flatMap((item) => item.content || [])
    .filter((part) => part.type === "output_text")
    .map((part) => part.text || "")
    .join("");
}

function pageMatchesRecord(record, source, meta, pageUrl) {
  if (!source.webSearch) return true;
  if (!permittedMatchTerm(record, source.matchTerm)) return false;
  const term = normalizeSearchText(source.matchTerm);
  const haystack = normalizeSearchText([
    meta.pageTitle,
    meta.description,
    pageUrl,
  ].filter(Boolean).join(" "));
  return haystack.includes(term);
}

async function discoverWebSources(record, kind, blockedHosts = []) {
  if (!DEEPSEEK_API_KEY) return [];

  const headline = record.headline || "game news";
  const personLed = /(interview|podcast|developer|designer|producer|director|采访|专访|访谈|播客|制作人|导演|设计师|开发者|编剧|创意总监|艺术总监)/i.test(headline);
  const searchGoal = kind === "cover"
    ? "Find source pages with same-title cover art, key art, or official game artwork."
    : personLed
      ? "Find source pages with a clearly identified photo of the exact person; the current interview image is preferred but another reliable photo of that person is acceptable."
      : "Find source pages with artwork, cover art, key art, or screenshots of the exact game or product named in the story.";

  const schema = {
    type: "object",
    additionalProperties: false,
    properties: {
      candidates: {
        type: "array",
        maxItems: 8,
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            url: { type: "string" },
            label: { type: "string" },
            title: { type: "string" },
            matchTerm: { type: "string" },
            reason: { type: "string" },
          },
          required: ["url", "label", "title", "matchTerm", "reason"],
        },
      },
    },
    required: ["candidates"],
  };

  const response = await fetch("https://api.deepseek.com/responses", {
    method: "POST",
    signal: AbortSignal.timeout(30_000),
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
      "Content-Type": "application/json",
      "User-Agent": USER_AGENT,
    },
    body: JSON.stringify({
      model: "deepseek-v4-flash",
      instructions: [
        "You are a search-only source finder for editorial media.",
        "Use web search and return source PAGE URLs, never direct image URLs or search-result URLs.",
        "Prefer official publisher/developer/platform/store pages, then reputable games/media reporting pages.",
        "Reject fan art, forums, wikis, Pinterest, image-CDN-only links, watermarked composites, reuploads, and pages whose subject identity is ambiguous.",
        "matchTerm must be copied verbatim from the supplied game title or headline and must identify the exact game/product/person shown by the candidate page.",
        "Do not claim that an image is verified; the caller will open every page and validate its metadata and image independently.",
      ].join(" "),
      input: JSON.stringify({
        kind,
        title_zh_cn: record.title?.title_zh_cn || null,
        title_en: record.title?.title_en || null,
        headline,
        searchGoal,
        maxCandidates: 8,
      }),
      tools: [{ type: "web_search" }],
      tool_choice: { type: "web_search" },
      reasoning: { effort: "none" },
      max_output_tokens: 1200,
      temperature: 0.1,
      text: {
        format: {
          type: "json_schema",
          name: "media_source_candidates",
          schema,
        },
      },
    }),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`DeepSeek web search HTTP ${response.status}`);
  if (Buffer.byteLength(body) > MAX_HTML_BYTES) {
    throw new Error("DeepSeek web search response is too large");
  }
  const data = JSON.parse(body);
  if (data.status === "failed") {
    throw new Error(data.error?.message || "DeepSeek web search failed");
  }
  const output = deepSeekOutputText(data);
  if (!output) throw new Error("DeepSeek web search returned no structured output");
  const parsed = JSON.parse(output);

  return (parsed.candidates || []).flatMap((candidate) => {
    try {
      if (!candidate.url?.startsWith("https://") || !permittedMatchTerm(record, candidate.matchTerm)) return [];
      const pageUrl = new URL(candidate.url);
      if (isBlockedSearchHost(pageUrl.hostname, blockedHosts) ||
          /\.(?:avif|gif|jpe?g|png|webp)$/i.test(pageUrl.pathname)) return [];
      return [{
        label: candidate.label || pageUrl.hostname,
        url: pageUrl.href,
        kind: "discovery",
        webSearch: true,
        matchTerm: candidate.matchTerm,
        alt: candidate.title || displayTitle(record),
      }];
    } catch {
      return [];
    }
  }).slice(0, 8);
}

async function mapLimit(items, limit, worker) {
  const queue = [...items];
  const runners = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length) await worker(queue.shift());
  });
  await Promise.all(runners);
}

function coverPreference(source) {
  const url = new URL(source.url);
  const host = url.hostname.toLowerCase();
  const path = url.pathname.toLowerCase();
  const isPsn = host === "store.playstation.com" && /\/(product|concept)\//.test(path);
  const isNintendo = host === "store-jp.nintendo.com" || /(^|\.)nintendo\.com$/.test(host);
  const isXboxStore = /(^|\.)(xbox|microsoft)\.com$/.test(host) && /\/games\/store\/|\/store\//.test(path);
  if (isPsn) return path.startsWith("/zh-hans-hk/") ? 0 : /^\/(?:zh-hant|zh|en)-hk\//.test(path) ? 1 : 2;
  if (isNintendo) return 3;
  if (isXboxStore) return 4;
  if (host === "store.steampowered.com") return 5;
  return 20 + sourceRank(source);
}

function eligibleCover(source) {
  return source.kind === "primary" || source.kind === "secondary" || source.webSearch === true;
}

function youtubeVideoId(input) {
  try {
    const url = new URL(input);
    if (url.hostname === "youtu.be") return url.pathname.split("/").filter(Boolean)[0] || null;
    if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
      if (url.pathname === "/watch") return url.searchParams.get("v");
      const match = url.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/);
      return match?.[1] || null;
    }
  } catch {}
  return null;
}

const youtubeImageCandidates = (videoId) => [
  `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`,
  `https://img.youtube.com/vi/${videoId}/hq720.jpg`,
  `https://img.youtube.com/vi/${videoId}/sddefault.jpg`,
  `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
];

function isXboxWireArticle(input) {
  try {
    const url = new URL(input);
    return url.protocol === "https:" && url.hostname === "news.xbox.com" &&
      /^\/[^/]+\/\d{4}\/\d{2}\/\d{2}\/[^/]+\/?$/.test(url.pathname);
  } catch { return false; }
}

function isSteamAppPage(input) {
  try {
    const url = new URL(input);
    return url.protocol === "https:" && url.hostname === "store.steampowered.com" &&
      /^\/app\/\d+(?:\/|$)/.test(url.pathname);
  } catch { return false; }
}

function xboxWireEditorialHero(pageUrl, html) {
  if (!isXboxWireArticle(pageUrl)) return null;
  const heroes = [];
  for (const tag of html.match(/<img\b[^>]*>/gi) || []) {
    const attrs = tagAttributes(tag);
    const classes = (attrs.class || "").split(/\s+/);
    if (!classes.includes("attachment-xwr-hero") || !classes.includes("wp-post-image") ||
        !attrs.src || !attrs.alt?.trim()) continue;
    let image;
    try { image = new URL(attrs.src, pageUrl); } catch { continue; }
    if (image.protocol !== "https:" || image.hostname !== "xboxwire.thesourcemediaassets.com" ||
        !/^\/sites\/\d+\/\d{4}\/\d{2}\/[^/]+\.(?:jpe?g|png|webp)$/i.test(image.pathname)) continue;
    heroes.push({ imageUrl: image.href, alt: attrs.alt.trim() });
  }
  return heroes.length === 1 ? heroes[0] : null;
}

function fourGamerEditorialGallery(pageUrl, html, primaryImage) {
  const page = new URL(pageUrl);
  if (page.protocol !== "https:" || page.hostname !== "www.4gamer.net" ||
      !/^\/games\/\d{3}\/G\d{6}\/\d{11}\/$/.test(page.pathname)) return [];
  const candidates = [];
  for (const tag of html.match(/<img\b[^>]*>/gi) || []) {
    const attrs = tagAttributes(tag);
    // Treat the gallery's literal path and dimensions as metadata, never
    // execute the page's JavaScript. Match both the thumbnail and original.
    const overlay = attrs.onclick?.match(/^return\s+OVERLAY_SS_open\(event,'([^']+)','(\d+)','(\d+)'\);?$/);
    if (!overlay || !attrs.src || !attrs.alt?.startsWith("画像ギャラリー No.")) continue;
    const [, path, width, height] = overlay;
    if (+width < 320 || +height < 320 || +width / +height < 1.15) continue;
    const file = path.startsWith(page.pathname + "SS/") ? path.slice(page.pathname.length + 3) : "";
    if (!/^\d{3,}\.(?:jpe?g|png|webp)$/i.test(file)) continue;
    let thumbnail;
    try { thumbnail = new URL(attrs.src, page); } catch { continue; }
    if (thumbnail.origin !== page.origin ||
        thumbnail.pathname !== page.pathname + "TN/" + file) continue;
    const original = new URL(path, page).href;
    if (original !== primaryImage && !candidates.includes(original)) candidates.push(original);
    if (candidates.length === 3) break;
  }
  return candidates;
}

async function discoverFromSource(source, record, { fetchPage = fetchLimited, kind = "editorial" } = {}) {
  if (source.imageUrl) {
    if (kind === "cover") throw new Error("cover image URL has no opened product page to confirm game identity");
    return {
      imageUrl: source.imageUrl,
      alt: source.alt || "",
      pageUrl: source.url,
    };
  }
  const videoId = source.kind === "primary" && youtubeVideoId(source.url);
  if (videoId) {
    if (kind === "cover") throw new Error("cover video page has no product-title metadata to confirm game identity");
    const [imageUrl, ...fallbackImageUrls] = youtubeImageCandidates(videoId);
    return { imageUrl, fallbackImageUrls, alt: "", pageUrl: source.url };
  }
  let result = await openSourcePage(source, fetchPage);
  // Roundups are discovery pages, never product identity evidence. Open only an
  // exact-title Xbox store link and run the ordinary product metadata checks.
  if (kind === "cover" && new URL(result.url).hostname === "news.xbox.com") {
    for (const match of result.bytes.toString("utf8").matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      const attrs = tagAttributes(match[1]);
      if (!attrs.href) continue;
      let linked;
      try { linked = new URL(attrs.href, result.url); } catch { continue; }
      if (linked.protocol !== "https:" || linked.hostname !== "www.xbox.com" || !/\/games\/store\//.test(linked.pathname)) continue;
      const title = decodeEntities(match[2].replace(/<[^>]+>/g, " ")).replace(/\s+[–—]\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}.*$/i, "").trim();
      if (identifyProductTitle(titleIdentityRecord(record), { documentTitle: title }, linked.href).status !== "match") continue;
      result = await openSourcePage({ ...source, url: linked.href }, fetchPage);
      break;
    }
  }
  let { meta } = result;
  if (!meta.imageUrl && kind === "editorial" && source.kind === "primary" && !source.webSearch) {
    // The article's own WordPress hero may be key art containing a title logo.
    const hero = xboxWireEditorialHero(result.url, result.bytes.toString("utf8"));
    if (hero) meta = { ...meta, ...hero };
  }
  if (kind === "editorial" && !source.webSearch &&
      (source.kind === "primary" || source.kind === "secondary") &&
      new URL(source.url).origin === new URL(result.url).origin &&
      new URL(source.url).pathname === new URL(result.url).pathname) {
    // 4Gamer social thumbnails can be undersized or portrait. Only try
    // full-size static gallery images linked by this exact selected report.
    const gallery = fourGamerEditorialGallery(result.url, result.bytes.toString("utf8"), meta.imageUrl);
    if (gallery.length) {
      if (meta.imageUrl) meta = { ...meta, fallbackImageUrls: gallery };
      else {
        const [imageUrl, ...fallbackImageUrls] = gallery;
        meta = { ...meta, imageUrl, fallbackImageUrls, alt: "" };
      }
    }
  }
  if (!meta.imageUrl) throw new Error("no usable social image metadata");
  if (kind === "cover") {
    const identity = identifyProductTitle(titleIdentityRecord(record), meta.productTitleMetadata, result.url);
    if (identity.status !== "match") {
      throw new Error(identity.status === "mismatch"
        ? `opened product title does not match this game: ${identity.pageTitle}`
        : "opened page has no definitive product title for this game");
    }
  }
  if (kind === "editorial" && source.webSearch &&
      (isSteamAppPage(source.url) || isSteamAppPage(result.url))) {
    const identity = identifyProductTitle(titleIdentityRecord(record), meta.productTitleMetadata, result.url);
    if (!isSteamAppPage(result.url) || identity.status !== "match") {
      throw new Error("searched Steam product did not confirm the exact game title");
    }
  }
  if (source.webSearch && !pageMatchesRecord(record, source, meta, result.url)) {
    throw new Error("searched page did not confirm the requested subject");
  }
  return { ...meta, pageUrl: result.url };
}

function imageAspect(width, height) {
  const ratio = width / height;
  if (ratio >= 0.9 && ratio <= 1.1) return "square";
  return ratio < 0.9 ? "portrait" : "landscape";
}

async function encodeUnderLimit(bytes, kind) {
  const metadata = await sharp(bytes, { failOn: "warning", limitInputPixels: 40_000_000 }).metadata();
  if (!metadata.width || !metadata.height || metadata.width < 320 || metadata.height < 320) {
    throw new Error("image dimensions are too small");
  }
  const aspect = imageAspect(metadata.width, metadata.height);
  if (kind === "editorial" && metadata.width / metadata.height < 1.15) {
    throw new Error("editorial candidate is not sufficiently landscape");
  }
  const widths = kind === "editorial" ? [1280, 1120, 960, 800] : [900, 800, 700, 600];
  for (const width of widths) {
    for (const quality of [84, 78, 72, 66]) {
      let pipeline = sharp(bytes).rotate();
      pipeline = kind === "editorial"
        ? pipeline.resize({ width, height: Math.round(width * 9 / 16), fit: "cover", position: "attention" })
        : pipeline.resize({ width, height: width, fit: "inside", withoutEnlargement: true });
      const output = await pipeline.jpeg({ quality, mozjpeg: true }).toBuffer();
      if (output.length <= TARGET_IMAGE_BYTES) return { output, aspect };
    }
  }
  throw new Error("could not encode below 500 KB");
}

async function downloadCandidate(candidate, kind, fetchImage = fetchLimited) {
  const urls = [candidate.imageUrl, ...(candidate.fallbackImageUrls || [])];
  let lastError;
  for (const url of urls) {
    try {
      const result = await fetchImage(url, MAX_IMAGE_BYTES, "image/avif,image/webp,image/*");
      if (!result.contentType.startsWith("image/")) throw new Error(`not an image (${result.contentType})`);
      const encoded = await encodeUnderLimit(result.bytes, kind);
      if (url !== candidate.imageUrl) candidate.alt = "";
      candidate.imageUrl = url;
      return encoded;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("no image candidate succeeded");
}

function mediaPath(edition, record, kind, publicRoot = PUBLIC_ROOT) {
  const slug = record.id.replace(/[^a-zA-Z0-9_-]+/g, "-");
  const relative = `media/briefs/${edition.date.slice(0, 4)}/${edition.date.slice(5, 7)}/${edition.id}/${slug}-${kind}.jpg`;
  return { relative, absolute: resolve(publicRoot, relative) };
}

async function resolveRecord(edition, record, kind, sourceList, apply, dependencies = {}) {
  const attempts = [];
  let reviewCandidate = null;
  for (const source of sourceList) {
    try {
      const candidate = await discoverFromSource(source, record, { fetchPage: dependencies.fetchPage, kind });
      const encoded = await downloadCandidate(candidate, kind, dependencies.fetchImage);
      const eligible = kind === "editorial"
      ? source.kind === "primary" || source.kind === "secondary" || source.webSearch === true
      : eligibleCover(source);
      const result = {
        recordId: record.id,
        kind,
        source: source.url,
        imageUrl: candidate.imageUrl,
        aspect: encoded.aspect,
        eligible,
      };
      if (!eligible) {
        reviewCandidate ||= {
          status: "candidate",
          ...result,
          attempts: [{
            label: source.label,
            url: source.url,
            error: "candidate did not pass relevance, source, or dimension checks",
          }],
        };
        continue;
      }
      if (!apply) return { status: "candidate", ...result };
      const target = mediaPath(edition, record, kind, dependencies.publicRoot);
      await mkdir(dirname(target.absolute), { recursive: true });
      await writeFile(target.absolute, encoded.output);
      const title = displayTitle(record);
      return {
        status: "applied",
        ...result,
        asset: {
          url: target.relative,
          alt: candidate.alt || `${title}${kind === "cover"
            ? "\u6e38\u620f\u5c01\u9762"
            : `\uff1a${record.headline || "\u76f8\u5173\u6d88\u606f"}\u76f8\u5173\u914d\u56fe`
          }`,
          credit: source.label,
          sourceUrl: candidate.pageUrl,
          kind,
          aspect: encoded.aspect,
        },
      };
    } catch (error) {
      attempts.push({ label: source.label, url: source.url, error: error.message });
    }
  }
  return reviewCandidate || { status: "unavailable", recordId: record.id, kind, attempts };
}

async function resolveWithWebFallback(edition, record, kind, sources, options) {
  const initial = await resolveRecord(edition, record, kind, sources, options.apply, options);
  if (!DEEPSEEK_API_KEY || initial.status === "applied" || initial.eligible === true) {
    return initial;
  }

  const blockedHosts = [
    ...(options.sourcePolicy?.manualDiscoveryOnly || []),
    ...(options.sourcePolicy?.blockedForImport || []),
  ];
  let webSources;
  try {
    webSources = await discoverWebSources(record, kind, blockedHosts);
  } catch (error) {
    return {
      ...initial,
      attempts: [
        ...(initial.attempts || []),
        { label: "DeepSeek web search", url: "https://api.deepseek.com/", error: error.message },
      ],
    };
  }
  if (!webSources.length) return initial;

  const searched = await resolveRecord(edition, record, kind, webSources, options.apply, options);
  if (searched.status === "applied" || searched.eligible === true) return searched;
  return {
    ...(initial.status === "candidate" ? initial : searched),
    attempts: [...(initial.attempts || []), ...(searched.attempts || [])],
  };
}

function unavailableMediaNote(kind, result) {
  const errors = (result.attempts || []).map((attempt) => String(attempt.error || ""));
  const categories = new Set();
  for (const error of errors) {
    if (/product title does not match|does not match this game/i.test(error)) {
      categories.add("来源页面商品身份与记录不符");
    } else if (/no definitive product title|no opened product page to confirm game identity|no product-title metadata/i.test(error)) {
      categories.add("来源页面缺少可核验的商品标题");
    } else if (/no usable social image metadata/i.test(error)) {
      categories.add("来源页面没有可用图片");
    } else if (/did not confirm the requested subject|candidate did not pass relevance/i.test(error)) {
      categories.add("来源页面未能确认对应的消息主题");
    } else if (/no image candidate succeeded|not an image|dimensions are too small|not sufficiently landscape|could not encode/i.test(error)) {
      categories.add("图片文件无法读取或处理");
    } else {
      // Do not persist raw exceptions: fetch errors can contain URLs, query values, or credentials.
      categories.add("来源页面无法访问或读取");
    }
  }
  if (!categories.size) categories.add("没有可尝试的媒体来源");
  const stableOrder = [
    "来源页面商品身份与记录不符",
    "来源页面缺少可核验的商品标题",
    "来源页面没有可用图片",
    "来源页面未能确认对应的消息主题",
    "图片文件无法读取或处理",
    "来源页面无法访问或读取",
    "没有可尝试的媒体来源",
  ];
  const reasons = stableOrder.filter((reason) => categories.has(reason));
  const mediaName = kind === "cover" ? "封面" : "配图";
  return `未能取得已核验${mediaName}：${reasons.join("；")}。`;
}

function setUnavailableMedia(item, kind, result) {
  if (result.status !== "unavailable") return false;
  const statusKey = kind === "cover" ? "cover_status" : "image_status";
  const noteKey = kind === "cover" ? "coverNote" : "imageNote";
  const note = unavailableMediaNote(kind, result);
  const changed = item[statusKey] !== "unavailable" || item[noteKey] !== note;
  item[statusKey] = "unavailable";
  item[noteKey] = note;
  return changed;
}

const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));
const writeJson = async (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");

async function revalidateExistingCover(edition, item, sources, options) {
  const oldCover = item.cover;
  if (!oldCover?.sourceUrl) {
    return { status: "preserved", recordId: item.id, kind: "cover", error: "existing cover has no source page to revalidate" };
  }

  let identity;
  try {
    identity = await inspectCoverIdentity({ url: oldCover.sourceUrl }, item, options.fetchPage);
  } catch (error) {
    return { status: "preserved", recordId: item.id, kind: "cover", source: oldCover.sourceUrl, error: `could not verify existing cover identity; retained it: ${error.message}` };
  }
  if (identity.status === "match") {
    return { status: "preserved", recordId: item.id, kind: "cover", source: oldCover.sourceUrl, note: "existing cover page title still confirms this game" };
  }
  if (identity.status === "unknown") {
    return { status: "preserved", recordId: item.id, kind: "cover", source: oldCover.sourceUrl, error: "existing cover page has no definitive product title; retained the verified cover" };
  }

  const mismatchNote = `原封面来源页面商品标题“${identity.pageTitle}”与“${displayTitle(item)}”不符。`;
  if (!options.apply) {
    return { status: "candidate", recordId: item.id, kind: "cover", source: oldCover.sourceUrl, error: `${mismatchNote} Use --apply to replace this cover.` };
  }

  delete item.cover;
  item.cover_status = "unavailable";
  item.coverNote = `${mismatchNote} 已移除错误封面，正在核验本条记录的其他来源。`;
  const result = await resolveWithWebFallback(edition, item, "cover", sources, options);
  if (result.status === "applied") {
    item.cover = result.asset;
    item.cover_status = "verified";
    delete item.coverNote;
  } else {
    item.cover_status = "unavailable";
    item.coverNote = `${mismatchNote} 未能从本条记录的可用来源取得已核验封面。`;
  }
  return { ...result, identityMismatch: identity.pageTitle, previousSource: oldCover.sourceUrl };
}

async function processEdition(manifestItem, options) {
  const path = resolve(options.dataRoot || DATA_ROOT, manifestItem.path);
  const edition = await readJson(path);
  if (options.revalidateCoverId && !(edition.upcoming || []).some((item) => item.id === options.revalidateCoverId)) {
    throw new Error(`upcoming record ${options.revalidateCoverId} not found in edition ${manifestItem.id}`);
  }
  if (options.recordId && ![...(edition.entries || []), ...(edition.upcoming || [])].some((item) => item.id === options.recordId)) {
    throw new Error(`record ${options.recordId} not found in edition ${manifestItem.id}`);
  }
  let changed = false;
  const results = [];

  await mapLimit(edition.entries, 4, async (entry) => {
    if (options.recordId && entry.id !== options.recordId) return;
    const sources = [...(entry.sources || [])]
      .filter((source) => source.url?.startsWith("https://"))
      .sort((a, b) => sourceRank(a) - sourceRank(b));
    const editorial = (entry.images || []).filter(asset => asset.kind === "editorial" && !asset.placeholder);
    let replacementSources = null;
    if (editorial.length) {
      const current = editorial[0];
      const originals = sources.filter(source => source.kind === "primary" && isXboxWireArticle(source.url));
      if (editorial.length !== 1 || entry.images.length !== 1 || !originals.length ||
          !isSteamAppPage(current.sourceUrl) ||
          current.url !== mediaPath(edition, entry, "editorial").relative) return;
      // Leave existing art untouched unless its opened Steam product is a known
      // mismatch and a verified original-source replacement is available.
      try {
        const opened = await openSourcePage({ url: current.sourceUrl }, options.fetchPage);
        const identity = identifyProductTitle(titleIdentityRecord(entry), opened.meta.productTitleMetadata, opened.url);
        if (!isSteamAppPage(opened.url) || identity.status !== "mismatch") return;
      } catch { return; }
      replacementSources = originals;
    }
    const result = replacementSources
      ? await resolveRecord(edition, entry, "editorial", replacementSources, options.apply, options)
      : await resolveWithWebFallback(edition, entry, "editorial", sources, options);
    results.push(result);
    if (result.status === "applied") {
      entry.images = [result.asset];
      entry.image_status = "verified";
      delete entry.imageNote;
      changed = true;
    } else if (!replacementSources && options.apply && setUnavailableMedia(entry, "editorial", result)) {
      changed = true;
    }
  });

  await mapLimit(edition.upcoming || [], 4, async (item) => {
    if (options.recordId && item.id !== options.recordId) return;
    const catalogSources =
      options.catalog?.games?.[item.title?.title_key]?.mediaSources || [];
    const candidates = [
      ...catalogSources,
      ...(item.mediaSources || []),
      item.source,
    ]
      .filter((source) => source?.url?.startsWith("https://"))
      .sort((a, b) => coverPreference(a) - coverPreference(b));
    if (options.revalidateCoverId === item.id && item.cover && !item.cover.placeholder) {
      const result = await revalidateExistingCover(edition, item, candidates, options);
      results.push(result);
      if (options.apply && result.status !== "preserved") changed = true;
      return;
    }
    if (item.cover?.kind === "cover" && !item.cover.placeholder) return;
    const result = await resolveWithWebFallback(edition, item, "cover", candidates, options);
    results.push(result);
    if (result.status === "applied") {
      item.cover = result.asset;
      item.cover_status = "verified";
      delete item.coverNote;
      changed = true;
    } else if (options.apply && setUnavailableMedia(item, "cover", result)) {
      changed = true;
    }
  });
  if (options.apply && changed) {
    edition.revised = true;
    await writeJson(path, edition);
  }
  return { edition, changed, results };
}

async function main() {
  const options = { apply: hasArg("--apply") };
  const manifest = await readJson(resolve(DATA_ROOT, "manifest.json"));
  options.catalog = await readJson(resolve("config/media-catalog.json"));
  options.sourcePolicy = await readJson(resolve("config/media-sources.json"));
  const editionArg = argValue("--edition");
  const revalidateCoverId = argValue("--revalidate-cover-id");
  if (revalidateCoverId && !editionArg) throw new Error("--revalidate-cover-id requires --edition=<edition-id>");
  if (revalidateCoverId && !/^[a-zA-Z0-9_-]+$/.test(revalidateCoverId)) throw new Error("invalid --revalidate-cover-id");
  options.revalidateCoverId = revalidateCoverId;
  options.recordId = revalidateCoverId;
  let items = hasArg("--all") ? manifest.editions : manifest.editions.filter(item => item.id === manifest.latest);
  if (editionArg) items = manifest.editions.filter((item) => item.id === editionArg);
  if (!items.length) throw new Error("no matching edition found");

  const audit = { generatedAt: new Date().toISOString(), apply: options.apply, webSearchEnabled: Boolean(DEEPSEEK_API_KEY), webSearchProvider: DEEPSEEK_API_KEY ? "deepseek" : null, editions: [] };
  let latestEdition = null;
  for (const item of items) {
    const result = await processEdition(item, options);
    audit.editions.push({ id: item.id, changed: result.changed, results: result.results });
    if (item.id === manifest.latest) latestEdition = result.edition;
  }
  if (options.apply && latestEdition) await writeJson(resolve(DATA_ROOT, "latest.json"), latestEdition);
  await mkdir(dirname(REPORT_PATH), { recursive: true });
  await writeJson(REPORT_PATH, audit);

  const flat = audit.editions.flatMap((edition) => edition.results);
  const summary = Object.groupBy(flat, (item) => item.status);
  console.log(`Media audit: ${flat.length} item(s); applied=${summary.applied?.length || 0}; candidate=${summary.candidate?.length || 0}; unavailable=${summary.unavailable?.length || 0}`);
  console.log(`Web source search: ${DEEPSEEK_API_KEY ? "enabled (DeepSeek web_search)" : "disabled (DEEPSEEK_API_KEY unavailable)"}`);
  console.log(`Report: ${REPORT_PATH}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error.stack || error.message);
    process.exit(1);
  });
}

export { discoverFromSource, processEdition, resolveRecord, fetchLimited };
