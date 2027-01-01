// Draws assets/night-city.svg: one building per day of public GitHub contributions.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const USER = process.env.USERNAME;
const NAME = "Eliron";
const WEEKS = 22;

async function load() {
  if (process.env.DATA_FILE) return JSON.parse(readFileSync(process.env.DATA_FILE, "utf8"));
  const query = `query($u:String!){user(login:$u){contributionsCollection{contributionCalendar{
    totalContributions weeks{contributionDays{date weekday contributionCount}}}}}}`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}`, "User-Agent": USER },
    body: JSON.stringify({ query, variables: { u: USER } }),
  });
  const json = await res.json();
  const cal = json.data?.user?.contributionsCollection?.contributionCalendar;
  if (!cal) throw new Error("GitHub returned no calendar: " + JSON.stringify(json));
  return cal;
}

const cal = await load();
const weeks = cal.weeks.slice(-WEEKS);
const W = 1000, H = 560;

// Repeatable pseudo-random numbers, so a quiet day gives an unchanged file.
let seed = 8565;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const n = (v) => +v.toFixed(1);
const poly = (...p) => "M" + p.map(([x, y]) => `${n(x)} ${n(y)}`).join("L") + "Z";

// Isometric grid: weeks run down to the right, days run down to the left.
const U = [31, 11], V = [-21, 11], S = 0.74;
const O = [170, 200];
const at = (w, d) => [O[0] + w * U[0] + d * V[0], O[1] + w * U[1] + d * V[1]];

const TIERS = [
  { min: 1, left: "#0c1c3d", right: "#132a58", roof: "#2b5fb8" },
  { min: 6, left: "#0d2148", right: "#15346e", roof: "#2f86f0" },
  { min: 20, left: "#0e2752", right: "#173f80", roof: "#45b4ff" },
  { min: 45, left: "#123063", right: "#1c4c96", roof: "#b5ecff" },
];

const days = weeks.flatMap((wk, w) => wk.contributionDays.map((d) => ({ w, d: d.weekday, c: d.contributionCount })));
days.sort((a, b) => a.w + a.d - (b.w + b.d) || a.w - b.w);

let lots = "", city = "";
for (const { w, d, c } of days) {
  const [x, y] = at(w, d);
  const a = [x, y], b = [x + U[0] * S, y + U[1] * S];
  const e = [b[0] + V[0] * S, b[1] + V[1] * S], f = [x + V[0] * S, y + V[1] * S];
  lots += poly(a, b, e, f);
  if (!c) continue;
  const h = 14 + 15.5 * Math.sqrt(c);
  const t = TIERS.findLast((t) => c >= t.min);
  const up = ([px, py]) => [px, py - h];
  let lit = "", cool = "";
  // Windows follow each wall: p0 is the wall's near-left foot, v its direction.
  const wall = (p0, v, cols) => {
    for (let r = 0; r < Math.floor((h - 10) / 9); r++)
      for (let k = 0; k < cols; k++) {
        const q = rnd();
        if (q < 0.42) continue;
        const s = (k + 0.5) / cols - 0.1, px = p0[0] + v[0] * s, py = p0[1] + v[1] * s - h + 7 + r * 9;
        const dx = v[0] * 0.2, dy = v[1] * 0.2;
        const path = poly([px, py], [px + dx, py + dy], [px + dx, py + dy + 4.2], [px, py + 4.2]);
        if (q > 0.9) cool += path; else lit += path;
      }
  };
  wall(f, [e[0] - f[0], e[1] - f[1]], 3);
  wall(e, [b[0] - e[0], b[1] - e[1]], 2);
  city += `<g class="b" style="animation-delay:${n(0.2 + w * 0.07 + d * 0.03)}s">` +
    `<path fill="${t.right}" d="${poly(up(f), up(e), e, f)}"/>` +
    `<path fill="${t.left}" d="${poly(up(e), up(b), b, e)}"/>` +
    `<path fill="${t.roof}" d="${poly(up(a), up(b), up(e), up(f))}"/>` +
    (lit ? `<path fill="#ffc86b" d="${lit}"/>` : "") +
    (cool ? `<path fill="#9fdcff" d="${cool}"/>` : "") +
    (t.min >= 45 ? `<path stroke="#7fa6d8" stroke-width="1.5" d="M${n(x)} ${n(y - h + 8)}v-20"/><circle class="k" cx="${n(x)}" cy="${n(y - h - 13)}" r="2.6" fill="#ff5a4f"/>` : "") +
    `</g>`;
}

let stars = "";
for (let i = 0; i < 90; i++)
  stars += `<circle${i % 4 ? "" : ` class="s" style="animation-delay:${n(rnd() * 5)}s"`} cx="${n(rnd() * W)}" cy="${n(rnd() * 300)}" r="${n(0.5 + rnd() * 1.1)}"/>`;

// The road runs along the front edge, with cars going both ways.
const r0 = at(-1.5, 7.9), r1 = at(WEEKS + 3, 7.9);
const road = `M${n(r0[0])} ${n(r0[1])}L${n(r1[0])} ${n(r1[1])}`;
const back = `M${n(r1[0])} ${n(r1[1] + 7)}L${n(r0[0])} ${n(r0[1] + 7)}`;
const car = (path, color, dur, begin) =>
  `<circle r="2.8" fill="${color}" cx="-20" cy="-20"><animateMotion path="${path}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/></circle>`;

const total = cal.totalContributions.toLocaleString("en-US");
const active = cal.weeks.flatMap((w) => w.contributionDays).filter((d) => d.contributionCount).length;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${NAME}: ${total} GitHub contributions in the last year, drawn as a city at night">
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050a18"/><stop offset=".6" stop-color="#0a1838"/><stop offset="1" stop-color="#12295a"/></linearGradient>
<clipPath id="c"><rect width="${W}" height="${H}" rx="14"/></clipPath>
</defs>
<style>
text{font-family:-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;fill:#f2f6ff}
.b{transform-box:fill-box;transform-origin:50% 100%;animation:up .9s cubic-bezier(.2,.8,.2,1) backwards}
.s{animation:tw 5s ease-in-out infinite}.k{animation:tw 2s ease-in-out infinite}
@keyframes up{from{transform:scaleY(0)}}
@keyframes tw{50%{opacity:.15}}
@media (prefers-reduced-motion:reduce){.b,.s,.k{animation:none}}
</style>
<g clip-path="url(#c)">
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<g fill="#dbe8ff">${stars}</g>
<circle cx="86" cy="84" r="34" fill="#f6ecd2"/><circle cx="74" cy="76" r="7" fill="#e4d6b4"/><circle cx="97" cy="93" r="5" fill="#e4d6b4"/><circle cx="92" cy="68" r="3.5" fill="#e4d6b4"/>
<path d="${lots}" fill="#0f2147"/>
<path d="${road}" stroke="#08122a" stroke-width="20" transform="translate(0 4)"/>
${car(road, "#ffe9b8", 15, 0)}${car(road, "#ffe9b8", 15, -6)}${car(road, "#ffe9b8", 19, -11)}${car(back, "#ff5a4f", 17, -3)}${car(back, "#ff5a4f", 17, -12)}
${city}
<text x="952" y="112" text-anchor="end" font-size="84" font-weight="700" letter-spacing="-2">${NAME}</text>
<text x="48" y="470" font-size="46" font-weight="700">${total}</text>
<text x="48" y="502" font-size="21" style="fill:#a9bfe6">contributions in the last year,</text>
<text x="48" y="529" font-size="21" style="fill:#a9bfe6">on ${active} days</text>
</g>
</svg>
`;
mkdirSync("assets", { recursive: true });
writeFileSync("assets/night-city.svg", svg);
console.log(`night-city.svg: ${(svg.length / 1024).toFixed(0)} KB, ${total} contributions`);
