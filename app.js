// ===== FaceMash Local: Elo + Ranking + Reset + Total Votes + Crown =====

// 100명이라면 꼭 100으로
const TOTAL = 100;
const EXT = "png";

// Elo
const INITIAL_RATING = 1000;
const K = 32;

// 랭킹이 빨리 보이게(10~30번 안쪽 체감) 하고 싶으면 1~3 추천
const MIN_MATCHES_FOR_RANKING = 1;

// 매칭: 랜덤 70% + 비슷한 점수 30% (선택)
const NEAR_MATCH_PROB = 0.30;
const NEAR_POOL_SIZE = 5;

const STORAGE_KEY = "facemash_scores_v1";
const VOTES_KEY = "facemash_total_votes_v1";

let leftNum = 1;
let rightNum = 2;
let prevPairKey = null;

// ---- helpers
const pad2 = (n) => String(n).padStart(2, "0");
const idOf = (n) => `char${pad2(n)}`;
const numOf = (id) => parseInt(id.replace("char", ""), 10);
const fileOf = (n) => `characters/${idOf(n)}.${EXT}`;
const allIds = () => Array.from({ length: TOTAL }, (_, i) => idOf(i + 1));
const randNum = () => Math.floor(Math.random() * TOTAL) + 1;

// ---- storage
function loadScores() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}
function saveScores(scores) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(scores));
}
function ensure(scores, id) {
  if (!scores[id]) scores[id] = { rating: INITIAL_RATING, matches: 0, wins: 0 };
  if (typeof scores[id].rating !== "number") scores[id].rating = INITIAL_RATING;
  if (typeof scores[id].matches !== "number") scores[id].matches = 0;
  if (typeof scores[id].wins !== "number") scores[id].wins = 0;
}
function ensureAll(scores) {
  for (const id of allIds()) ensure(scores, id);
}

// ---- votes counter
function loadTotalVotes() {
  const v = parseInt(localStorage.getItem(VOTES_KEY) || "0", 10);
  return Number.isFinite(v) ? v : 0;
}
function saveTotalVotes(v) {
  localStorage.setItem(VOTES_KEY, String(v));
}
function renderTotalVotes() {
  const el = document.getElementById("totalVotes");
  if (!el) return;
  el.textContent = `Total votes: ${loadTotalVotes()}`;
}

// ---- Elo
function expected(ra, rb) {
  return 1 / (1 + Math.pow(10, (rb - ra) / 400));
}

// ---- matching helpers
function pickNear(baseId, scores) {
  const base = scores[baseId].rating;
  const candidates = allIds()
    .filter((id) => id !== baseId)
    .map((id) => ({ id, diff: Math.abs(scores[id].rating - base) }))
    .sort((a, b) => a.diff - b.diff);

  const pool = candidates.slice(0, Math.min(NEAR_POOL_SIZE, candidates.length));
  return pool[Math.floor(Math.random() * pool.length)].id;
}

function pickPair(scores) {
  ensureAll(scores);

  const useNear = Math.random() < NEAR_MATCH_PROB;
  let aId, bId;

  if (!useNear) {
    const a = randNum();
    let b;
    do { b = randNum(); } while (b === a);
    aId = idOf(a);
    bId = idOf(b);
  } else {
    // 덜 등장한 캐릭터 우선 노출
    const baseId = allIds().sort((x, y) => scores[x].matches - scores[y].matches)[0];
    aId = baseId;
    bId = pickNear(aId, scores);
  }

  // avoid same pair twice in a row
  const key = [aId, bId].sort().join("__");
  if (key === prevPairKey) {
    let b;
    do { b = randNum(); } while (idOf(b) === aId);
    bId = idOf(b);
  }
  prevPairKey = [aId, bId].sort().join("__");

  return [aId, bId];
}

// ---- UI state
function setActive(which) {
  const b = document.getElementById("btnBattle");
  const r = document.getElementById("btnRanking");
  b.classList.toggle("active", which === "battle");
  r.classList.toggle("active", which === "ranking");
}

function showView(which) {
  const viewBattle = document.getElementById("viewBattle");
  const viewRanking = document.getElementById("viewRanking");

  if (which === "ranking") {
    viewBattle.style.display = "none";
    viewRanking.style.display = "block";
    setActive("ranking");
    renderRanking();
  } else {
    viewRanking.style.display = "none";
    viewBattle.style.display = "block";
    setActive("battle");
  }
}

function updateUI() {
  const scores = loadScores();
  ensureAll(scores);
  saveScores(scores);

  const leftId = idOf(leftNum);
  const rightId = idOf(rightNum);

  document.getElementById("leftImg").src = fileOf(leftNum);
  document.getElementById("rightImg").src = fileOf(rightNum);

  document.getElementById("leftName").textContent = `${leftId} (${Math.round(scores[leftId].rating)})`;
  document.getElementById("rightName").textContent = `${rightId} (${Math.round(scores[rightId].rating)})`;
}

// ---- Ranking (Top 10 + Crown for #1)
function renderRanking() {
  const tbody = document.getElementById("rankingBody");
  const scores = loadScores();
  ensureAll(scores);

  const rows = allIds()
    .map((id) => {
      const s = scores[id];
      const winRate = s.matches > 0 ? (s.wins / s.matches) : 0;
      return { id, rating: s.rating, matches: s.matches, wins: s.wins, winRate };
    })
    .filter((r) => r.matches >= MIN_MATCHES_FOR_RANKING)
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 10);

  tbody.innerHTML = "";

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5">Not enough data yet. Need ${MIN_MATCHES_FOR_RANKING}+ matches for a character.</td></tr>`;
    return;
  }

  rows.forEach((r, i) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${i + 1}</td>
      <td>${i === 0 ? "👑 " : ""}${r.id}</td>
      <td>${Math.round(r.rating)}</td>
      <td>${r.matches}</td>
      <td>${(r.winRate * 100).toFixed(1)}%</td>
    `;
    tbody.appendChild(tr);
  });
}

// ---- Game flow
function nextMatch() {
  const scores = loadScores();
  ensureAll(scores);

  const [aId, bId] = pickPair(scores);
  leftNum = numOf(aId);
  rightNum = numOf(bId);

  updateUI();
}

function vote(side) {
  const scores = loadScores();
  ensureAll(scores);

  const leftId = idOf(leftNum);
  const rightId = idOf(rightNum);

  const winner = side === "left" ? leftId : rightId;
  const loser  = side === "left" ? rightId : leftId;

  const rw = scores[winner].rating;
  const rl = scores[loser].rating;

  const ew = expected(rw, rl);
  const el = 1 - ew;

  scores[winner].rating = rw + K * (1 - ew);
  scores[loser].rating  = rl + K * (0 - el);

  scores[winner].wins += 1;
  scores[winner].matches += 1;
  scores[loser].matches += 1;

  saveScores(scores);

  // total votes +1
  saveTotalVotes(loadTotalVotes() + 1);
  renderTotalVotes();

  // keep ranking live if open
  if (document.getElementById("viewRanking").style.display === "block") {
    renderRanking();
  }

  nextMatch();
}

// ---- Reset
function resetAll() {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(VOTES_KEY);

  prevPairKey = null;
  leftNum = 1;
  rightNum = 2;

  // rebuild fresh scores
  const scores = {};
  ensureAll(scores);
  saveScores(scores);

  renderTotalVotes();
  renderRanking();
  showView("battle");
  nextMatch();
}

// ---- Init
function init() {
  // init storage if empty
  const scores = loadScores();
  ensureAll(scores);
  saveScores(scores);

  renderTotalVotes();

  // vote clicks
  document.getElementById("leftImg").addEventListener("click", () => vote("left"));
  document.getElementById("rightImg").addEventListener("click", () => vote("right"));

  // nav buttons
  document.getElementById("btnBattle").addEventListener("click", () => showView("battle"));
  document.getElementById("btnRanking").addEventListener("click", () => showView("ranking"));
  document.getElementById("btnReset").addEventListener("click", resetAll);

  showView("battle");
  nextMatch();
}

init();