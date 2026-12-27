import { defineConfig } from 'astro/config';

// 도구와 노트는 2026-12 에 sungd.uk 로 옮겼다. 여기는 옛 주소를 새 주소로 넘기기만 한다
const TO = 'https://sungd.uk';
const TOOLS = ['blog-operation', 'book-analysis', 'book-hunt', 'claude-code-tracking', 'claude-dashboard-patches', 'election', 'hallboard', 'keep-in-touch', 'maccal', 'now-web', 'pause-on-mic', 'reading-assistant', 'server-console', 'switch2-buying', 'switchboard', 'term-radar', 'traffic-board', 'travel', 'walkthrough', 'watch-workout', 'whooing-tools'];
// 「왜 만들었나」나 「개발기」가 따로 있던 도구
const WITH_LOG = ['career-radar', 'claude-warmup', 'claude-watch', 'coupons', 'galaxy-voice-bridge', 'ml-job-board', 'pack-up', 'peon-ping', 'pillbox', 'session-tabs', 'sleep-now', 'wallcal'];
const NOTES = ['2026-conferences', '2027-conferences', 'claude-code-tips', 'claude-directory-structure', 'claude-skill-md', 'claude-subagents', 'code-review', 'git-checkout', 'github-project', 'ide', 'macos', 'mongodb-data-versioning', 'tablet-dev-with-ngrok'];

const redirects: Record<string, string> = { '/kagong': `${TO}/kagong/`, '/kagong/privacy': `${TO}/kagong/privacy/`, '/': `${TO}/tools/`, '/notes': `${TO}/notes/`, '/book-hunt/making': `${TO}/tools/book-hunt/`,
  // 이름을 바꾼 도구는 새 주소를 잇지 않고 목록으로 보낸다
  '/gimpo-seat': `${TO}/tools/`, '/gimpo-seat/making': `${TO}/tools/` };
for (const s of [...TOOLS, ...WITH_LOG]) redirects[`/${s}`] = `${TO}/tools/${s}/`;
for (const s of WITH_LOG) for (const p of ['why', 'making']) redirects[`/${s}/${p}`] = `${TO}/tools/${s}/log/`;
for (const s of NOTES) redirects[`/notes/${s}`] = `${TO}/notes/${s}/`;

export default defineConfig({ site: 'https://dev.sungd.uk', redirects });
