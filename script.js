const KEY = "gym-log-v1";
const THEME_KEY = "gym-log-theme";
const OLD_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function $(id) {
  return document.getElementById(id);
}

function icon(name) {
  return '<svg class="ic"><use href="#i-' + name + '"/></svg>';
}

function badge() {
  const b = document.createElement("span");
  b.className = "ok";
  b.innerHTML = icon("check");
  b.setAttribute("role", "img");
  b.setAttribute("aria-label", "Completed");
  return b;
}

function dayKey(date) {
  return date.getFullYear() + "-" + (date.getMonth() + 1) + "-" + date.getDate();
}

function fmt(n) {
  return Number(n).toLocaleString(undefined, { maximumFractionDigits: 1 });
}

function load() {
  const state = { splits: [], logs: {}, history: [] };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved) {
      if (Array.isArray(saved.history)) state.history = saved.history;
      if (Array.isArray(saved.splits)) {
        state.splits = saved.splits;
        if (saved.logs && typeof saved.logs === "object") state.logs = saved.logs;
      } else if (Array.isArray(saved.plan)) {
        saved.plan.forEach(function (d, i) {
          if (d && (d.title || (d.exercises && d.exercises.length))) {
            state.splits.push({ id: Date.now() + i, name: d.title || OLD_NAMES[i], exercises: d.exercises || [] });
          }
        });
      }
    }
  } catch (e) {}
  const today = dayKey(new Date());
  Object.keys(state.logs).forEach(function (k) {
    if (k.split("|")[0] !== today) delete state.logs[k];
  });
  return state;
}

let state = load();
let selectedId = state.splits.length ? state.splits[0].id : null;
let editingId = null;

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {}
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').setAttribute("content", theme === "dark" ? "#08080a" : "#e4e4e7");
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch (e) {}
}

$("themeBtn").addEventListener("click", function () {
  setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
});

const now = new Date();
const hour = now.getHours();
$("greet").textContent = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
$("date").textContent = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
$("sideDate").textContent = now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

function currentSplit() {
  return (
    state.splits.find(function (s) {
      return s.id === selectedId;
    }) || null
  );
}

function logKey(split) {
  return dayKey(new Date()) + "|" + split.id;
}

function setsFor(split, ex) {
  const k = logKey(split);
  if (!state.logs[k]) state.logs[k] = {};
  const logs = state.logs[k];
  if (!logs[ex.id]) {
    logs[ex.id] = Array.from({ length: ex.sets }, function () {
      return { kg: ex.kg, reps: ex.reps, done: false };
    });
  }
  return logs[ex.id];
}

function allDone(sets) {
  return sets.length > 0 && sets.every(function (s) { return s.done; });
}

function isSplitDone(split) {
  if (!split.exercises.length) return false;
  const logs = state.logs[logKey(split)];
  if (!logs) return false;
  return split.exercises.every(function (ex) {
    return logs[ex.id] && allDone(logs[ex.id]);
  });
}

function finishedToday(split) {
  const key = dayKey(new Date());
  return state.history.some(function (h) {
    return h.date === key && h.splitId === split.id;
  });
}

function lookup(name) {
  const n = name.trim().toLowerCase();
  let last = null;
  let best = null;
  for (let i = state.history.length - 1; i >= 0; i--) {
    const found = state.history[i].exercises.find(function (x) {
      return x.name.trim().toLowerCase() === n;
    });
    if (found) {
      if (!last) last = found;
      found.sets.forEach(function (s) {
        if (!best || s.kg > best.kg) best = s;
      });
    }
  }
  return { last: last, best: best };
}

function hintText(name) {
  const r = lookup(name);
  const parts = [];
  if (r.last && r.last.sets.length) {
    const top = r.last.sets.reduce(function (m, s) {
      return s.kg > m.kg ? s : m;
    }, r.last.sets[0]);
    parts.push("Last: " + fmt(top.kg) + " kg \u00d7 " + top.reps);
  }
  if (r.best) parts.push("Best: " + fmt(r.best.kg) + " kg");
  return parts.join(" \u00b7 ");
}

function stats() {
  const split = currentSplit();
  const out = { exCount: 0, exDone: 0, setsTotal: 0, setsDone: 0, volume: 0, top: 0 };
  if (!split) return out;
  out.exCount = split.exercises.length;
  split.exercises.forEach(function (ex) {
    const sets = setsFor(split, ex);
    out.setsTotal += sets.length;
    if (allDone(sets)) out.exDone++;
    sets.forEach(function (s) {
      if (s.done) {
        out.setsDone++;
        out.volume += s.kg * s.reps;
        out.top = Math.max(out.top, s.kg);
      }
    });
  });
  return out;
}

function addSplit() {
  const id = Date.now();
  state.splits.push({ id: id, name: "Split " + (state.splits.length + 1), exercises: [] });
  selectedId = id;
  update();
}

function renderSplits() {
  const nav = $("splitNav");
  nav.replaceChildren();
  state.splits.forEach(function (split) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "dpill" + (split.id === selectedId ? " sel" : "");
    const name = document.createElement("span");
    name.className = "pn";
    name.textContent = split.name || "Untitled";
    const small = document.createElement("small");
    const n = split.exercises.length;
    small.textContent = n + (n === 1 ? " exercise" : " exercises");
    b.append(name, small);
    if (isSplitDone(split) || finishedToday(split)) b.appendChild(badge());
    b.addEventListener("click", function () {
      selectedId = split.id;
      update();
    });
    nav.appendChild(b);
  });
  const add = document.createElement("button");
  add.type = "button";
  add.className = "dpill addsplit";
  add.textContent = "+ Add split";
  add.addEventListener("click", function () {
    addSplit();
    $("dayTitle").focus();
    $("dayTitle").select();
  });
  nav.appendChild(add);

  const split = currentSplit();
  $("splitBar").hidden = !split;
  const input = $("dayTitle");
  if (split && document.activeElement !== input) input.value = split.name;
}

function renderExercises() {
  const list = $("exList");
  list.replaceChildren();
  const split = currentSplit();
  $("exEmpty").hidden = !!(split && split.exercises.length);
  $("exEmpty").textContent = split ? "No exercises in this split yet. Tap Add exercise to start." : "Create your first split, for example Push, Pull or Legs.";
  if (!split) return;

  split.exercises.forEach(function (ex) {
    const sets = setsFor(split, ex);
    const done = allDone(sets);
    const card = document.createElement("article");
    card.className = "excard" + (done ? " done" : "");

    const head = document.createElement("div");
    head.className = "exhead";
    const info = document.createElement("div");
    const name = document.createElement("div");
    name.className = "exname";
    const nameText = document.createElement("span");
    nameText.textContent = ex.name;
    name.appendChild(nameText);
    if (done) name.appendChild(badge());
    const meta = document.createElement("div");
    meta.className = "exmeta";
    meta.textContent = "Plan: " + ex.sets + " \u00d7 " + ex.reps + " @ " + fmt(ex.kg) + " kg";
    info.append(name, meta);
    const hint = hintText(ex.name);
    if (hint) {
      const h = document.createElement("div");
      h.className = "exmeta";
      h.textContent = hint;
      info.appendChild(h);
    }

    const btns = document.createElement("div");
    btns.className = "exbtns";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "del";
    edit.setAttribute("aria-label", "Edit exercise");
    edit.innerHTML = icon("edit");
    edit.addEventListener("click", function () {
      openDialog(ex);
    });
    const del = document.createElement("button");
    del.type = "button";
    del.className = "del";
    del.setAttribute("aria-label", "Delete exercise");
    del.innerHTML = icon("x");
    del.addEventListener("click", function () {
      if (!confirm("Delete " + ex.name + " from this split?")) return;
      split.exercises = split.exercises.filter(function (x) { return x.id !== ex.id; });
      clearLogs(ex.id);
      update();
    });
    btns.append(edit, del);
    head.append(info, btns);
    card.appendChild(head);

    const sh = document.createElement("div");
    sh.className = "sethead";
    ["Set", "Kg", "Reps", "Done", ""].forEach(function (t) {
      const s = document.createElement("span");
      s.textContent = t;
      sh.appendChild(s);
    });
    card.appendChild(sh);

    sets.forEach(function (s, i) {
      const row = document.createElement("div");
      row.className = "setrow" + (s.done ? " done" : "");

      const n = document.createElement("span");
      n.className = "n";
      n.textContent = i + 1;

      const kg = document.createElement("input");
      kg.type = "number";
      kg.min = "0";
      kg.step = "0.5";
      kg.inputMode = "decimal";
      kg.value = s.kg;
      kg.setAttribute("aria-label", "Weight in kg");
      kg.addEventListener("input", function () {
        s.kg = parseFloat(kg.value) || 0;
        refresh();
      });

      const reps = document.createElement("input");
      reps.type = "number";
      reps.min = "0";
      reps.inputMode = "numeric";
      reps.value = s.reps;
      reps.setAttribute("aria-label", "Reps");
      reps.addEventListener("input", function () {
        s.reps = parseInt(reps.value, 10) || 0;
        refresh();
      });

      const tog = document.createElement("button");
      tog.type = "button";
      tog.className = "tog";
      tog.setAttribute("aria-label", "Mark set done");
      tog.innerHTML = icon("check");
      tog.addEventListener("click", function () {
        s.done = !s.done;
        update();
      });

      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "del";
      rm.setAttribute("aria-label", "Remove set");
      rm.innerHTML = icon("x");
      rm.addEventListener("click", function () {
        sets.splice(i, 1);
        update();
      });

      row.append(n, kg, reps, tog, rm);
      card.appendChild(row);
    });

    const add = document.createElement("button");
    add.type = "button";
    add.className = "addset";
    add.textContent = "+ Add set";
    add.addEventListener("click", function () {
      const prev = sets[sets.length - 1];
      sets.push({ kg: prev ? prev.kg : ex.kg, reps: prev ? prev.reps : ex.reps, done: false });
      update();
    });
    card.appendChild(add);

    list.appendChild(card);
  });
}

function weekCount() {
  const keys = {};
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    keys[dayKey(d)] = true;
  }
  const seen = {};
  state.history.forEach(function (h) {
    if (keys[h.date]) seen[h.date] = true;
  });
  return Object.keys(seen).length;
}

function renderStats() {
  const s = stats();
  const split = currentSplit();
  const percent = s.setsTotal ? Math.round((s.setsDone / s.setsTotal) * 100) : 0;
  const complete = s.setsTotal > 0 && s.setsDone === s.setsTotal;
  const title = $("sessionTitle");
  title.textContent = split && split.name ? split.name : "Workout";
  if (complete) title.appendChild(badge());
  $("bigSets").textContent = s.setsDone;
  $("bigVol").textContent = fmt(s.volume);
  $("meter").style.width = percent + "%";
  $("tEx").textContent = s.exCount;
  $("tSets").textContent = s.setsTotal;
  $("tTop").textContent = fmt(s.top);
  $("ring").style.setProperty("--p", percent);
  if (complete) $("ringText").innerHTML = icon("check");
  else $("ringText").textContent = percent + "%";
  $("kSets").textContent = s.setsDone + "/" + s.setsTotal;
  $("kEx").textContent = s.exDone + "/" + s.exCount;
  const w = weekCount();
  $("kWeek").textContent = w + (w === 1 ? " workout" : " workouts");
  $("finishBtn").disabled = s.setsDone === 0;
}

function renderBars() {
  const box = $("bars");
  box.replaceChildren();
  const cols = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = dayKey(d);
    const vol = state.history.reduce(function (sum, h) {
      return h.date === key ? sum + h.volume : sum;
    }, 0);
    cols.push({ d: d, vol: vol, today: i === 0 });
  }
  const max = Math.max.apply(null, cols.map(function (c) { return c.vol; }).concat([1]));
  cols.forEach(function (c) {
    const col = document.createElement("div");
    col.className = "bcol" + (c.today ? " today" : "");
    const track = document.createElement("div");
    track.className = "btrack";
    track.title = fmt(c.vol) + " kg";
    const fill = document.createElement("div");
    fill.className = "bfill";
    fill.style.height = (c.vol / max) * 100 + "%";
    track.appendChild(fill);
    const label = document.createElement("span");
    label.textContent = c.d.toLocaleDateString(undefined, { weekday: "narrow" });
    col.append(track, label);
    box.appendChild(col);
  });
}

function renderRecent() {
  const box = $("recentList");
  box.replaceChildren();
  const items = state.history.slice(-3).reverse();
  $("recentEmpty").hidden = items.length > 0;
  items.forEach(function (h) {
    const parts = h.date.split("-").map(Number);
    const date = new Date(parts[0], parts[1] - 1, parts[2]);
    const percent = h.planned ? Math.min(100, Math.round((h.sets / h.planned) * 100)) : 100;

    const card = document.createElement("article");
    card.className = "rcard";
    const top = document.createElement("div");
    top.className = "rtop";
    const title = document.createElement("strong");
    title.textContent = date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) + (h.title ? " \u00b7 " + h.title : "");
    if (percent === 100) title.appendChild(badge());
    const mini = document.createElement("span");
    mini.className = "mini";
    mini.style.setProperty("--p", percent);
    top.append(title, mini);

    const status = document.createElement("div");
    status.className = "rstatus";
    const dot = document.createElement("i");
    const label = document.createElement("span");
    label.textContent = fmt(h.volume) + " kg volume \u00b7 " + h.sets + " sets";
    status.append(dot, label);

    const detail = document.createElement("p");
    detail.className = "rdetail";
    detail.textContent = h.exercises.map(function (x) { return x.name; }).join(", ") + " \u00b7 top " + fmt(h.top) + " kg";

    card.append(top, status, detail);
    box.appendChild(card);
  });
}

function refresh() {
  renderStats();
  save();
}

function update() {
  renderSplits();
  renderExercises();
  renderStats();
  renderBars();
  renderRecent();
  save();
}

function clearLogs(id) {
  Object.keys(state.logs).forEach(function (k) {
    delete state.logs[k][id];
  });
}

let toastTimer;

function showToast(text) {
  const t = $("toast");
  t.replaceChildren();
  t.appendChild(badge());
  const s = document.createElement("span");
  s.textContent = text;
  t.appendChild(s);
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    t.hidden = true;
  }, 2600);
}

const dlg = $("exDialog");

function openDialog(ex) {
  editingId = ex ? ex.id : null;
  $("dlgTitle").textContent = ex ? "Edit exercise" : "Add exercise";
  $("fName").value = ex ? ex.name : "";
  $("fSets").value = ex ? ex.sets : 3;
  $("fReps").value = ex ? ex.reps : 10;
  $("fKg").value = ex ? ex.kg : 0;
  dlg.showModal();
  $("fName").focus();
}

$("addExBtn").addEventListener("click", function () {
  if (!currentSplit()) addSplit();
  $("workout").scrollIntoView({ behavior: "smooth", block: "start" });
  openDialog(null);
});

$("dlgCancel").addEventListener("click", function () {
  dlg.close();
});

$("exForm").addEventListener("submit", function (e) {
  e.preventDefault();
  const split = currentSplit();
  const name = $("fName").value.trim();
  if (!split || !name) return;
  const data = {
    name: name,
    sets: Math.max(1, parseInt($("fSets").value, 10) || 1),
    reps: Math.max(1, parseInt($("fReps").value, 10) || 1),
    kg: Math.max(0, parseFloat($("fKg").value) || 0)
  };
  if (editingId) {
    const ex = split.exercises.find(function (x) { return x.id === editingId; });
    if (ex) {
      Object.assign(ex, data);
      clearLogs(ex.id);
    }
  } else {
    split.exercises.push(Object.assign({ id: Date.now() }, data));
  }
  dlg.close();
  update();
});

$("dayTitle").addEventListener("input", function () {
  const split = currentSplit();
  if (!split) return;
  split.name = $("dayTitle").value.trim();
  renderSplits();
  renderStats();
  save();
});

$("delSplit").addEventListener("click", function () {
  const split = currentSplit();
  if (!split) return;
  if (!confirm("Delete " + (split.name || "this split") + " and all its exercises?")) return;
  delete state.logs[logKey(split)];
  state.splits = state.splits.filter(function (s) { return s.id !== split.id; });
  selectedId = state.splits.length ? state.splits[0].id : null;
  update();
});

$("finishBtn").addEventListener("click", function () {
  const split = currentSplit();
  if (!split) return;
  const exercises = [];
  let volume = 0, sets = 0, top = 0, planned = 0;
  split.exercises.forEach(function (ex) {
    const all = setsFor(split, ex);
    planned += all.length;
    const done = all.filter(function (s) { return s.done; });
    if (!done.length) return;
    exercises.push({
      name: ex.name,
      sets: done.map(function (s) { return { kg: s.kg, reps: s.reps }; })
    });
    done.forEach(function (s) {
      volume += s.kg * s.reps;
      sets++;
      top = Math.max(top, s.kg);
    });
  });
  if (!sets) return;
  state.history.push({
    date: dayKey(new Date()),
    splitId: split.id,
    ts: Date.now(),
    title: split.name,
    volume: volume,
    sets: sets,
    planned: planned,
    top: top,
    exercises: exercises
  });
  state.history = state.history.slice(-300);
  delete state.logs[logKey(split)];
  update();
  showToast("Workout saved");
});

document.querySelectorAll(".nav-link").forEach(function (link) {
  link.addEventListener("click", function () {
    const target = link.getAttribute("href");
    document.querySelectorAll(".nav-link").forEach(function (l) {
      l.classList.toggle("active", l.getAttribute("href") === target);
    });
  });
});

const installBtn = $("installBtn");
const installHelp = $("installHelp");
let installEvent = null;

const isStandalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function showHelp(text) {
  $("installText").textContent = text;
  installHelp.hidden = false;
}

if (!isStandalone) {
  if (isIos) installBtn.hidden = false;

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    installEvent = e;
    installBtn.hidden = false;
  });

  window.addEventListener("appinstalled", function () {
    installEvent = null;
    installBtn.hidden = true;
    installHelp.hidden = true;
  });
}

installBtn.addEventListener("click", function () {
  if (installEvent) {
    installEvent.prompt();
    installEvent.userChoice.then(function (choice) {
      if (choice.outcome === "accepted") installBtn.hidden = true;
      installEvent = null;
    });
  } else if (isIos) {
    showHelp("To install on iPhone or iPad: open this page in Safari, tap the Share button, then choose Add to Home Screen.");
  } else {
    showHelp("To install, open your browser menu and choose Install app or Add to Home Screen.");
  }
});

$("installClose").addEventListener("click", function () {
  installHelp.hidden = true;
});

setTheme(document.documentElement.dataset.theme);
update();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  });
}
