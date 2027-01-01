import { mkdir, writeFile } from "node:fs/promises";

const username = process.env.PROFILE_USERNAME || "QuangHuyUte";
const token = process.env.GITHUB_TOKEN;
const api = "https://api.github.com";

const headers = {
  Accept: "application/vnd.github+json",
  "User-Agent": "QuangHuyUte-profile-metrics",
  "X-GitHub-Api-Version": "2022-11-28",
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
};

async function getJson(path) {
  const response = await fetch(`${api}${path}`, { headers });
  if (!response.ok) {
    throw new Error(`GitHub API ${response.status}: ${path}`);
  }
  return response.json();
}

function xml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function compact(value) {
  return Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function label(value, max = 23) {
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
}

const languageColors = {
  Python: "#3572A5",
  JavaScript: "#F1E05A",
  TypeScript: "#3178C6",
  Java: "#B07219",
  Handlebars: "#F7931E",
  "Jupyter Notebook": "#DA5B0B",
  HTML: "#E34C26",
  CSS: "#563D7C",
  Jinja: "#A52A22",
  Shell: "#89E051",
};

const [profile, repositories] = await Promise.all([
  getJson(`/users/${username}`),
  getJson(`/users/${username}/repos?type=owner&sort=pushed&direction=desc&per_page=100`),
]);

const repos = repositories.filter((repo) => !repo.archived);
const owned = repos.filter((repo) => !repo.fork);
const totals = owned.reduce(
  (result, repo) => ({
    stars: result.stars + repo.stargazers_count,
    forks: result.forks + repo.forks_count,
  }),
  { stars: 0, forks: 0 },
);

const languageResponses = await Promise.all(
  owned.map(async (repo) => {
    try {
      return await getJson(`/repos/${username}/${encodeURIComponent(repo.name)}/languages`);
    } catch (error) {
      console.warn(`Skipping language data for ${repo.name}: ${error.message}`);
      return {};
    }
  }),
);

const languageTotals = new Map();
for (const languages of languageResponses) {
  for (const [language, bytes] of Object.entries(languages)) {
    languageTotals.set(language, (languageTotals.get(language) || 0) + bytes);
  }
}

const topLanguages = [...languageTotals.entries()]
  .sort((a, b) => b[1] - a[1])
  .slice(0, 5);
const languageBytes = topLanguages.reduce((sum, [, bytes]) => sum + bytes, 0) || 1;
const latest = owned[0];
const activeSince = Date.now() - 90 * 24 * 60 * 60 * 1000;
const recentlyActive = owned.filter((repo) => new Date(repo.pushed_at).getTime() >= activeSince).length;
const generated = new Intl.DateTimeFormat("en", {
  year: "numeric",
  month: "short",
  day: "2-digit",
  timeZone: "UTC",
}).format(new Date());

const INK = "#07070D", PANEL = "#12121F", WHITE = "#F6F7FB", MUTED = "#A9B0C6";
const DISPLAY = "Impact, 'Arial Black', 'Segoe UI Black', sans-serif";
const BODY = "'Segoe UI', Helvetica, Arial, sans-serif";
const stats = [
  [owned.length, "REPOSITORIES", "#00E5FF"],
  [compact(totals.stars), "STARS", "#FFE600"],
  [compact(profile.followers), "FOLLOWERS", "#FF2E88"],
  [recentlyActive, "ACTIVE · 90 DAYS", "#8B5CF6"],
];
const cards = stats
  .map(([value, name, color], index) => {
    const x = 36 + index * 222;
    return `<polygon points="${x + 16},${96 + 7} ${x + 206},${96 + 7} ${x + 198},${196 + 7} ${x + 8},${196 + 7}" fill="${color}"/>
    <polygon points="${x + 8},96 ${x + 198},96 ${x + 190},196 ${x},196" fill="${PANEL}" stroke="${WHITE}" stroke-width="3" stroke-linejoin="round"/>
    <text x="${x + 26}" y="152" font-family="${DISPLAY}" font-size="44" fill="${WHITE}">${xml(value)}</text>
    <text x="${x + 26}" y="178" font-family="${DISPLAY}" font-size="13" letter-spacing="2" fill="${color}">${name}</text>`;
  })
  .join("");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="250" viewBox="0 0 960 250" role="img" aria-labelledby="title desc">
  <title id="title">${xml(username)}'s live GitHub stats</title>
  <desc id="desc">${owned.length} repositories, ${totals.stars} stars and ${profile.followers} followers. Updated ${xml(generated)}.</desc>
  <defs>
    <pattern id="dotC" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="1.9" fill="#00E5FF"/></pattern>
    <radialGradient id="fade" cx="1" cy="0" r="1"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <mask id="m"><rect width="100%" height="100%" fill="url(#fade)"/></mask>
  </defs>
  <rect width="960" height="250" rx="18" fill="${INK}"/>
  <rect width="960" height="250" fill="url(#dotC)" mask="url(#m)" opacity=".45"/>
  <text x="32" y="62" font-family="${DISPLAY}" font-size="36" fill="#00E5FF" opacity=".9">LIVE STATS</text>
  <text x="40" y="62" font-family="${DISPLAY}" font-size="36" fill="#FF2E88" opacity=".9">LIVE STATS</text>
  <text x="36" y="62" font-family="${DISPLAY}" font-size="36" fill="${WHITE}" stroke="${INK}" stroke-width="1.5" paint-order="stroke">LIVE STATS</text>
  <text x="924" y="48" text-anchor="end" font-family="${DISPLAY}" font-size="13" letter-spacing="2" fill="${MUTED}">UPDATED ${xml(generated.toUpperCase())}</text>
  <text x="924" y="68" text-anchor="end" font-family="${BODY}" font-size="12" fill="${MUTED}">latest push: ${xml(label(latest?.name || "—", 40))}</text>
  ${cards}
  <rect x="0" y="0" width="960" height="3" fill="#00E5FF" opacity=".25"><animate attributeName="y" values="0;250" dur="5s" repeatCount="indefinite"/></rect>
  <text x="36" y="232" font-family="${BODY}" font-size="11" fill="#6F7690">rendered daily from the GitHub API with GitHub Actions</text>
</svg>`;
await mkdir("metrics", { recursive: true });
await writeFile("metrics/profile.svg", `${svg}\n`, "utf8");
console.log(`Rendered metrics/profile.svg for ${username}`);
