// Fills the project list in README.md: every public repository with a live website gets a card.
// To keep a repository off the profile, give it the topic "hide-from-profile".
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const USER = process.env.USERNAME;
const RETAKE = process.env.GITHUB_EVENT_NAME === "workflow_dispatch";

// Shown first, in this order, with these names.
const FIRST = {
  "Better-then-ninite": "AppForge",
  DistroHub: "OSPulse",
  zemer: "Zemer",
  "all-AI-There-is": "AI Atlas",
  Morph: "Morph",
  "TryHackMe-IL": "TryHackMe IL",
};
const SKIP = [USER, "anima-list", "Wallpapers"];
// Used instead of the repository description.
const TEXT = { DistroHub: "Find your next operating system: search, compare and get recommendations." };

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const site = (r) =>
  r.has_pages ? `https://${USER}.github.io/${r.name}/` : /^https?:\/\//.test(r.homepage || "") ? r.homepage : "";

// "AppForge: pick your apps" under the title AppForge becomes "Pick your apps".
function about(r, name) {
  let s = TEXT[r.name] || r.description || "";
  if (s.toLowerCase().startsWith(name.toLowerCase() + ": ")) s = s.slice(name.length + 2);
  return s && s[0].toUpperCase() + s.slice(1);
}

async function load() {
  if (process.env.REPOS_FILE) return JSON.parse(readFileSync(process.env.REPOS_FILE, "utf8"));
  const res = await fetch(`https://api.github.com/users/${USER}/repos?per_page=100&sort=created`, {
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, "User-Agent": USER },
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  return res.json();
}

async function open(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

function shoot(url, file) {
  const args = ["--headless=new", "--no-sandbox", "--hide-scrollbars", "--window-size=1280,800",
    "--virtual-time-budget=10000", `--screenshot=${process.cwd()}/${file}`, url];
  if (process.env.CHROME_PROXY) args.unshift(`--proxy-server=${process.env.CHROME_PROXY}`);
  try {
    execFileSync("google-chrome", args, { timeout: 90000, stdio: "ignore" });
  } catch (err) {
    console.log(`Screenshot failed for ${url}: ${err.message}`);
  }
}

const names = Object.keys(FIRST);
const rank = (r) => (names.includes(r.name) ? names.indexOf(r.name) : names.length);
const repos = (await load())
  .filter((r) => !r.private && !r.fork && !r.archived && site(r))
  .filter((r) => !SKIP.includes(r.name) && !(r.topics || []).includes("hide-from-profile"))
  .sort((a, b) => rank(a) - rank(b) || b.created_at.localeCompare(a.created_at));

mkdirSync("assets", { recursive: true });
const cards = [];
for (const r of repos) {
  const url = site(r);
  const file = `assets/${r.name}.png`;
  const html = await open(url);
  if (html === null) {
    console.log(`${r.name}: the website did not open`);
    if (!existsSync(file)) continue; // new and not ready yet: the next run tries again
  } else if (RETAKE || !existsSync(file)) shoot(url, file);
  if (!existsSync(file)) continue;
  const title = FIRST[r.name] || r.name.replace(/[-_]+/g, " ");
  const name = esc(title), link = esc(url), desc = esc(about(r, title));
  const text = desc && `${desc}<br><br>\n`;
  cards.push(`<td width="50%" valign="top">
<a href="${link}"><img src="${file}" alt="${name} website"></a>
<h3>${name}</h3>
${text}<a href="${link}">Open the site</a> · <a href="https://github.com/${USER}/${r.name}">Code</a>
</td>`);
}
if (!cards.length) throw new Error("No projects found, README left as it was");

let table = "<table>\n";
for (let i = 0; i < cards.length; i += 2)
  table += `<tr>\n${cards[i]}\n${cards[i + 1] || '<td width="50%"></td>'}\n</tr>\n`;
table += "</table>";

const [start, end] = ["<!-- projects:start -->", "<!-- projects:end -->"];
const readme = readFileSync("README.md", "utf8");
const a = readme.indexOf(start), b = readme.indexOf(end);
if (a < 0 || b < a) throw new Error("README.md has lost its projects markers");
writeFileSync("README.md", readme.slice(0, a + start.length) + "\n" + table + "\n" + readme.slice(b));
console.log(`${cards.length} projects: ${repos.map((r) => r.name).join(", ")}`);
