/* ============================================================
   药学复习 · 应用逻辑
   - 间隔重复使用 SM-2 算法（Anki 同款思路）
   - 进度与自建内容保存在 localStorage
   ============================================================ */

const STORE_KEY = "pharma-review-v1";
const DAY = 86400000;
const todayStr = () => new Date().toISOString().slice(0, 10);

// ---------- 持久化存储 ----------
function loadStore() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; }
  catch { return {}; }
}
function saveStore() { localStorage.setItem(STORE_KEY, JSON.stringify(store)); }

let store = loadStore();
store.cardProgress = store.cardProgress || {};   // id -> {ease, interval, reps, due, lastSeen}
store.quizStats   = store.quizStats   || {};     // id -> {seen, correct, wrong}
store.userCards   = store.userCards   || [];     // 用户自建卡片
store.userQuiz    = store.userQuiz    || [];     // 用户自建题目
store.wrongQuiz   = store.wrongQuiz   || [];     // 错题本 id 列表
store.dailyLog    = store.dailyLog    || {};     // 日期 -> 复习卡片数
saveStore();

// ---------- 数据合并（内置 + 用户） ----------
const allCards = () => [...BUILTIN_CARDS, ...store.userCards];
const allQuiz  = () => [...BUILTIN_QUIZ, ...store.userQuiz];

function subjectsOf(items) {
  return [...new Set(items.map(x => x.subject))];
}

// ---------- SM-2 算法 ----------
// quality: 0(重来) 3(困难) 4(良好) 5(简单)
function defaultProg() { return { ease: 2.5, interval: 0, reps: 0, due: todayStr(), lastSeen: null }; }

function applySM2(prog, quality) {
  if (quality < 3) {
    prog.reps = 0;
    prog.interval = 0; // 当天再现 / <1天
  } else {
    if (prog.reps === 0) prog.interval = 1;
    else if (prog.reps === 1) prog.interval = 6;
    else prog.interval = Math.round(prog.interval * prog.ease);
    prog.reps += 1;
  }
  prog.ease = Math.max(1.3, prog.ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
  const next = new Date(Date.now() + prog.interval * DAY);
  prog.due = next.toISOString().slice(0, 10);
  prog.lastSeen = todayStr();
  return prog;
}

// 预测下次间隔（用于按钮上的提示文字）
function previewInterval(prog, quality) {
  const p = { ...prog };
  if (quality < 3) return "<1天";
  if (p.reps === 0) return "1天";
  if (p.reps === 1) return "6天";
  const i = Math.round(p.interval * p.ease);
  return i + "天";
}

function isDue(id) {
  const p = store.cardProgress[id];
  if (!p) return true; // 没学过 = 到期
  return p.due <= todayStr();
}

// ============================================================
//  标签页切换
// ============================================================
document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(tab.dataset.tab).classList.add("active");
    if (tab.dataset.tab === "stats") renderStats();
    if (tab.dataset.tab === "review") refreshReviewIntro();
    if (tab.dataset.tab === "quiz") refreshQuizIntro();
  });
});

function fillSubjectSelect(sel, items, withAll = true) {
  const subs = subjectsOf(items);
  sel.innerHTML = (withAll ? `<option value="__all">全部科目</option>` : "") +
    subs.map(s => `<option value="${s}">${s}</option>`).join("");
}

// ============================================================
//  卡片复习
// ============================================================
const reviewSubject = document.getElementById("reviewSubject");

function refreshReviewIntro() {
  fillSubjectSelect(reviewSubject, allCards());
  const sub = reviewSubject.value || "__all";
  const pool = allCards().filter(c => sub === "__all" || c.subject === sub);
  const due = pool.filter(c => isDue(c.id)).length;
  document.getElementById("dueSummary").innerHTML =
    `该范围共 <b>${pool.length}</b> 张卡片，其中 <b style="color:var(--brand)">${due}</b> 张今天到期需要复习。`;
}
reviewSubject.addEventListener("change", refreshReviewIntro);

let session = null; // {queue:[card...], idx, total, reviewed}

function buildReviewSession(cramAll) {
  const sub = reviewSubject.value || "__all";
  let pool = allCards().filter(c => sub === "__all" || c.subject === sub);
  if (!cramAll) pool = pool.filter(c => isDue(c.id));
  // 排序：到期早的优先 / 没学过的排前
  pool.sort((a, b) => {
    const pa = store.cardProgress[a.id]?.due || "0000";
    const pb = store.cardProgress[b.id]?.due || "0000";
    return pa.localeCompare(pb);
  });
  return pool;
}

function startReview(cramAll) {
  const queue = buildReviewSession(cramAll);
  if (queue.length === 0) {
    alert("这个范围现在没有到期的卡片啦！可以选「考前冲刺（全部）」或换个科目。");
    return;
  }
  session = { queue, idx: 0, total: queue.length, reviewed: 0 };
  document.getElementById("reviewIntro").classList.add("hidden");
  document.querySelector("#review .toolbar").classList.add("hidden");
  document.getElementById("reviewArea").classList.remove("hidden");
  showCard();
}

function showCard() {
  const card = session.queue[session.idx];
  document.getElementById("cardSubject").textContent = card.subject;
  document.getElementById("cardFront").innerHTML = card.front;
  document.getElementById("cardBack").innerHTML = card.back;
  document.getElementById("cardBack").classList.add("hidden");
  document.getElementById("flipRow").classList.remove("hidden");
  document.getElementById("rateRow").classList.add("hidden");
  const pct = (session.reviewed / session.total) * 100;
  document.getElementById("reviewProgress").style.width = pct + "%";
}

document.getElementById("flipBtn").addEventListener("click", () => {
  const card = session.queue[session.idx];
  const prog = store.cardProgress[card.id] || defaultProg();
  document.getElementById("cardBack").classList.remove("hidden");
  document.getElementById("flipRow").classList.add("hidden");
  document.getElementById("rateRow").classList.remove("hidden");
  document.getElementById("hardInt").textContent = previewInterval(prog, 3);
  document.getElementById("goodInt").textContent = previewInterval(prog, 4);
  document.getElementById("easyInt").textContent = previewInterval(prog, 5);
});

document.querySelectorAll(".btn.rate").forEach(btn => {
  btn.addEventListener("click", () => {
    const quality = parseInt(btn.dataset.q, 10);
    const card = session.queue[session.idx];
    const prog = store.cardProgress[card.id] || defaultProg();
    applySM2(prog, quality);
    store.cardProgress[card.id] = prog;
    store.dailyLog[todayStr()] = (store.dailyLog[todayStr()] || 0) + 1;
    saveStore();

    session.reviewed++;
    // 评为"重来"：本次会话稍后再出现一次
    if (quality < 3) session.queue.push(card);

    session.idx++;
    if (session.idx >= session.queue.length) finishReview();
    else showCard();
  });
});

function finishReview() {
  document.getElementById("reviewArea").classList.add("hidden");
  document.getElementById("reviewProgress").style.width = "100%";
  const box = document.getElementById("reviewDone");
  box.classList.remove("hidden");
  document.getElementById("reviewDoneMsg").innerHTML =
    `本次复习了 <b>${session.reviewed}</b> 张卡片，已记录进度。<br>明天再回来，系统会把该复习的卡片端到你面前 💪`;
}

document.getElementById("startDue").addEventListener("click", () => startReview(false));
document.getElementById("startCram").addEventListener("click", () => startReview(true));
document.getElementById("endReview").addEventListener("click", finishReview);

// ============================================================
//  自测刷题
// ============================================================
const quizSubject = document.getElementById("quizSubject");
let quizSession = null; // {queue, idx, correct, fromWrong}

function refreshQuizIntro() {
  fillSubjectSelect(quizSubject, allQuiz());
  const sub = quizSubject.value || "__all";
  const pool = allQuiz().filter(q => sub === "__all" || q.subject === sub);
  document.getElementById("quizSummary").innerHTML =
    `该范围共 <b>${pool.length}</b> 道题，错题本里有 <b style="color:var(--red)">${store.wrongQuiz.length}</b> 道待消灭。`;
}
quizSubject.addEventListener("change", refreshQuizIntro);

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function startQuiz(onlyWrong) {
  let pool;
  if (onlyWrong) {
    pool = allQuiz().filter(q => store.wrongQuiz.includes(q.id));
    if (pool.length === 0) { alert("错题本是空的，先去刷题吧！"); return; }
  } else {
    const sub = quizSubject.value || "__all";
    pool = allQuiz().filter(q => sub === "__all" || q.subject === sub);
    if (pool.length === 0) { alert("这个科目还没有题目。"); return; }
  }
  quizSession = { queue: shuffle(pool), idx: 0, correct: 0, fromWrong: onlyWrong };
  document.getElementById("quizIntro").classList.add("hidden");
  document.querySelector("#quiz .toolbar").classList.add("hidden");
  document.getElementById("quizArea").classList.remove("hidden");
  document.getElementById("quizDone").classList.add("hidden");
  showQuestion();
}

function showQuestion() {
  const q = quizSession.queue[quizSession.idx];
  document.getElementById("quizCounter").textContent = `第 ${quizSession.idx + 1} / ${quizSession.queue.length} 题`;
  document.getElementById("quizScore").textContent = `已答对 ${quizSession.correct}`;
  document.getElementById("quizProgress").style.width = (quizSession.idx / quizSession.queue.length) * 100 + "%";
  document.getElementById("quizQ").textContent = q.q;
  document.getElementById("quizFeedback").classList.add("hidden");
  document.getElementById("quizNext").classList.add("hidden");

  const box = document.getElementById("quizOptions");
  box.innerHTML = "";
  const letters = ["A", "B", "C", "D", "E", "F"];
  q.options.forEach((opt, i) => {
    const b = document.createElement("button");
    b.className = "opt";
    b.innerHTML = `<span class="letter">${letters[i]}</span><span>${opt}</span>`;
    b.addEventListener("click", () => answerQuiz(i, b));
    box.appendChild(b);
  });
}

function answerQuiz(choice, btnEl) {
  const q = quizSession.queue[quizSession.idx];
  const opts = document.querySelectorAll("#quizOptions .opt");
  opts.forEach((o, i) => {
    o.classList.add("disabled");
    o.style.pointerEvents = "none";
    if (i === q.answer) o.classList.add("correct");
  });
  const correct = choice === q.answer;
  if (!correct) btnEl.classList.add("wrong");

  // 统计
  const st = store.quizStats[q.id] || { seen: 0, correct: 0, wrong: 0 };
  st.seen++;
  if (correct) {
    st.correct++;
    quizSession.correct++;
    // 答对则移出错题本
    store.wrongQuiz = store.wrongQuiz.filter(id => id !== q.id);
  } else {
    st.wrong++;
    if (!store.wrongQuiz.includes(q.id)) store.wrongQuiz.push(q.id);
  }
  store.quizStats[q.id] = st;
  saveStore();

  const fb = document.getElementById("quizFeedback");
  fb.className = "quiz-feedback " + (correct ? "ok" : "no");
  fb.innerHTML = (correct ? "✅ <b>答对了！</b><br>" : "❌ <b>答错了。</b>正确答案：" + ["A","B","C","D"][q.answer] + "<br>") +
    `<span style="color:var(--muted)">解析：</span>${q.explain}`;
  fb.classList.remove("hidden");
  document.getElementById("quizNext").classList.remove("hidden");
  document.getElementById("quizScore").textContent = `已答对 ${quizSession.correct}`;
}

document.getElementById("quizNext").addEventListener("click", () => {
  quizSession.idx++;
  if (quizSession.idx >= quizSession.queue.length) finishQuiz();
  else showQuestion();
});

function finishQuiz() {
  document.getElementById("quizArea").classList.add("hidden");
  const box = document.getElementById("quizDone");
  box.classList.remove("hidden");
  const total = quizSession.queue.length;
  const rate = Math.round((quizSession.correct / total) * 100);
  document.getElementById("quizDoneTitle").textContent = rate >= 80 ? "🎉 很棒！" : rate >= 60 ? "👍 继续加油" : "💪 多练几遍";
  document.getElementById("quizDoneMsg").innerHTML =
    `共 ${total} 题，答对 <b>${quizSession.correct}</b> 题，正确率 <b>${rate}%</b>。<br>` +
    (store.wrongQuiz.length ? `错题本现有 <b style="color:var(--red)">${store.wrongQuiz.length}</b> 道题，记得回来「只练错题本」。` : "错题本已清空，太强了！");
}

document.getElementById("startQuiz").addEventListener("click", () => startQuiz(false));
document.getElementById("startWrong").addEventListener("click", () => startQuiz(true));

// ============================================================
//  添加内容
// ============================================================
document.getElementById("saveCard").addEventListener("click", () => {
  const subject = document.getElementById("addCardSubject").value.trim() || "药物化学";
  const front = document.getElementById("addCardFront").value.trim();
  const back = document.getElementById("addCardBack").value.trim();
  if (!front || !back) { alert("正面和背面都要填哦"); return; }
  store.userCards.push({ id: "u" + Date.now(), subject, front, back });
  saveStore();
  document.getElementById("addCardFront").value = "";
  document.getElementById("addCardBack").value = "";
  flash("cardSaved", "已保存 ✓");
});

document.getElementById("saveQuiz").addEventListener("click", () => {
  const subject = document.getElementById("addQzSubject").value.trim() || "药物化学";
  const q = document.getElementById("addQzQ").value.trim();
  const opts = ["A","B","C","D"].map(L => document.getElementById("addQz" + L).value.trim());
  const answer = parseInt(document.getElementById("addQzAnswer").value, 10);
  const explain = document.getElementById("addQzExplain").value.trim();
  if (!q || opts.some(o => !o)) { alert("题干和四个选项都要填"); return; }
  store.userQuiz.push({ id: "uq" + Date.now(), subject, q, options: opts, answer, explain: explain || "（无解析）" });
  saveStore();
  ["addQzQ","addQzA","addQzB","addQzC","addQzD","addQzExplain"].forEach(id => document.getElementById(id).value = "");
  flash("quizSaved", "已保存 ✓");
});

function flash(id, msg) {
  const el = document.getElementById(id);
  el.textContent = msg;
  setTimeout(() => el.textContent = "", 2000);
}

// 导出 / 导入 / 重置
document.getElementById("exportData").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(store, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `药学复习备份_${todayStr()}.json`;
  a.click();
});

document.querySelector(".import-label").addEventListener("click", () => document.getElementById("importData").click());
document.getElementById("importData").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      store = JSON.parse(reader.result);
      saveStore();
      alert("导入成功！页面将刷新。");
      location.reload();
    } catch { alert("文件格式不对，导入失败。"); }
  };
  reader.readAsText(file);
});

document.getElementById("resetData").addEventListener("click", () => {
  if (confirm("确定清空所有学习进度和自建内容吗？此操作不可恢复（建议先导出备份）。")) {
    localStorage.removeItem(STORE_KEY);
    location.reload();
  }
});

// ============================================================
//  统计
// ============================================================
function renderStats() {
  const cards = allCards();
  const learned = cards.filter(c => store.cardProgress[c.id]).length;
  const mastered = cards.filter(c => (store.cardProgress[c.id]?.interval || 0) >= 6).length;
  const dueToday = cards.filter(c => isDue(c.id)).length;
  const todayCount = store.dailyLog[todayStr()] || 0;

  const quizStats = Object.values(store.quizStats);
  const totalAnswered = quizStats.reduce((s, x) => s + x.seen, 0);
  const totalCorrect = quizStats.reduce((s, x) => s + x.correct, 0);
  const accuracy = totalAnswered ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

  document.getElementById("statsGrid").innerHTML = `
    ${statBox(todayCount, "今日已复习卡片")}
    ${statBox(dueToday, "今日待复习")}
    ${statBox(learned + "/" + cards.length, "已学卡片")}
    ${statBox(mastered, "已掌握 (≥6天)")}
    ${statBox(accuracy + "%", "刷题正确率")}
    ${statBox(store.wrongQuiz.length, "错题本剩余")}
  `;

  // 各科目进度
  const subs = subjectsOf(cards);
  document.getElementById("subjectStats").innerHTML = "<h3>各科目卡片掌握度</h3>" + subs.map(s => {
    const list = cards.filter(c => c.subject === s);
    const done = list.filter(c => (store.cardProgress[c.id]?.interval || 0) >= 6).length;
    const pct = Math.round((done / list.length) * 100);
    return `<div class="subject-row">
      <h4>${s}</h4>
      <div class="bar"><div style="width:${pct}%"></div></div>
      <div class="meta">已掌握 ${done} / ${list.length}（${pct}%）</div>
    </div>`;
  }).join("");
}
function statBox(num, label) {
  return `<div class="stat-box"><div class="stat-num">${num}</div><div class="stat-label">${label}</div></div>`;
}

// ---------- 初始化 ----------
refreshReviewIntro();
refreshQuizIntro();
