"use strict";

const $ = selector => document.querySelector(selector);
const native = window.webkit?.messageHandlers.daylist;
const storageKey = "daylist.v1";
const paths = {
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 3 6 3 8H3c0-2 3-2 3-8m4 11q2 2 4 0"/>',
  live: '<circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/><path d="M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
  tick: '<path d="m5 12 5 5 9-10"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  grip: [5,12,19].map(y => [9,15].map(x =>
    `<circle cx="${x}" cy="${y}" r="1.65" stroke="none" fill="currentColor"/>`).join("")).join(""),
  notes: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  plus: '<path d="M12 3v18M3 12h18"/>'
};
function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}
for (const root of [document, $("#row").content]) {
  root.querySelectorAll("[data-icon]").forEach(i => i.innerHTML = icon(i.dataset.icon));
}

let tasks = [], filter = "all", editing, active = false, liveEnabled = false, dragging, toastTimer;
let loaded = false, pendingReminder = "";
const editor = $("#editor"), actions = $("#actions"), scrollArea = $("#scroll");
const dates = ["due", "check"];
const day = date => new Date(date).toDateString();

function midnightTomorrow() {
  const date = new Date();
  date.setHours(24, 0, 0, 0);
  return date.getTime();
}

function visible(task) {
  if (filter === "all") return true;
  return dates.some(key => task[key] && (filter === "today"
    ? day(task[key]) === day(Date.now()) || (!task.done && task[key] < Date.now())
    : task[key] >= midnightTomorrow()));
}

function when(ms) {
  const date = new Date(ms);
  const label = day(ms) === day(Date.now()) ? "Today" :
    day(ms) === day(midnightTomorrow()) ? "Tomorrow" :
    date.toLocaleDateString(undefined, {month:"short", day:"numeric",
      year:date.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined});
  return label + ", " + date.toLocaleTimeString(undefined, {hour:"numeric",minute:"2-digit"});
}

function row(task, index, group) {
  const element = $("#row").content.firstElementChild.cloneNode(true);
  element.dataset.id = task.id;
  const checkbox = element.querySelector(".check"), handle = element.querySelector(".handle");
  checkbox.ariaLabel = (task.done ? "Reopen " : "Complete ") + task.title;
  checkbox.onclick = () => {
    task.done = !task.done;
    commit();
    if (task.done) native?.postMessage({action:"haptic"});
  };
  element.querySelector(".title").textContent = task.title;
  element.querySelector(".edit").onclick = () => edit(task);
  const meta = element.querySelector(".meta");
  if (task.done) {
    handle.remove();
    return element;
  }
  for (const key of dates) {
    if (!task[key]) continue;
    const span = document.createElement("span");
    span.className = key === "check" ? "follow" : task[key] < Date.now() ? "late" : "";
    span.innerHTML = icon(key === "due" ? "calendar" : "bell");
    const label = when(task[key]);
    span.append(key === "check" ? "Check " + label.replace(/^Today|^Tomorrow/, word => word.toLowerCase()) : label);
    span.ariaLabel = (key === "check" ? "Check on " : "Due ") + when(task[key]);
    meta.append(span);
  }
  if (task.notes) {
    const note = document.createElement("span");
    note.ariaLabel = "Has details";
    note.innerHTML = icon("notes");
    meta.append(note);
  }
  handle.ariaLabel = "Move " + task.title;
  handle.disabled = group.length < 2;
  handle.onclick = () => {
    const options = [];
    if (index > 0) options.push(["Move up", () => move(group, index, index-1)]);
    if (index < group.length-1) options.push(["Move down", () => move(group, index, index+1)]);
    choose(task.title, "Drag the dotted handle to reorder.", options);
  };
  handle.onpointerdown = event => startDrag(event, group, index, element);
  return element;
}

// Reorder just the visible slots. Hidden and completed items keep their positions.
function move(group, from, to) {
  group.splice(to, 0, ...group.splice(from, 1));
  const members = new Set(group);
  let index = 0;
  tasks = tasks.map(item => members.has(item) ? group[index++] : item);
  commit();
}

function startDrag(event, group, index, element) {
  if (!event.isPrimary || event.button !== 0 || dragging) return;
  const handle = event.currentTarget, start = event.clientY, initialScroll = scrollArea.scrollTop;
  handle.setPointerCapture(event.pointerId);
  let y = start, frame, to = index;
  const rows = [...$("#open").children];
  const centers = rows.map(item => item.getBoundingClientRect().top + item.offsetHeight/2);
  function track() {
    const bounds = scrollArea.getBoundingClientRect();
    if (y < bounds.top + 32) scrollArea.scrollTop -= 6;
    if (y > bounds.bottom - 32) scrollArea.scrollTop += 6;
    const shift = y - start + scrollArea.scrollTop - initialScroll;
    element.style.transform = `translateY(${shift}px)`;
    to = centers.filter((c,i) => i !== index && c < centers[index] + shift).length;
    rows.forEach((item,i) => {
      if (i === index) return;
      const offset = i > index && i <= to ? -1 : i < index && i >= to ? 1 : 0;
      item.style.transform = `translateY(${offset * element.offsetHeight}px)`;
    });
    frame = requestAnimationFrame(track);
  }
  handle.onpointermove = e => {
    y = e.clientY;
    if (!dragging && Math.abs(y - start) > 4) {
      dragging = true;
      element.classList.add("dragging");
      track();
    }
  };
  handle.onpointerup = handle.onpointercancel = handle.onlostpointercapture = e => {
    handle.onpointermove = handle.onpointerup = handle.onpointercancel = handle.onlostpointercapture = null;
    if (!dragging) return;
    cancelAnimationFrame(frame);
    dragging = false;
    handle.onclick = null;
    if (e.type === "pointerup" && to !== index) move(group, index, to);
    else render();
  };
}

function render() {
  if (dragging) return;
  $("#date").textContent = new Date().toLocaleDateString("en-US",{weekday:"long", month:"long", day:"numeric"});
  document.querySelectorAll("[data-filter]").forEach(button => {
    button.setAttribute("aria-pressed", button.dataset.filter === filter);
  });
  const open = tasks.filter(t => !t.done);
  const shown = open.filter(visible), completed = tasks.filter(t => t.done && visible(t));
  $("#count").textContent = open.length;
  $("#open").replaceChildren(...shown.map(row));
  $("#completed").hidden = !completed.length;
  $("#completed span").textContent = completed.length;
  $("#done").replaceChildren(...completed.map(row));
  $("#empty").hidden = shown.length > 0;
  $("#empty strong").textContent = filter === "upcoming" ? "Nothing coming up" :
    filter === "today" ? "Nothing left for today" : tasks.length ? "All caught up" : "A fresh start";
  $("#empty p").textContent = filter === "upcoming" ? "Future dates and check-ins appear here." :
    filter === "today" ? "Today’s reminders and overdue tasks appear here." :
    tasks.length ? "Enjoy the rest of your day." : "Tap Add task to start your list.";
}

function commit() {
  render();
  if (native) native.postMessage({action:"save", tasks});
  else {
    try { localStorage.setItem(storageKey, JSON.stringify(tasks)); }
    catch { warning("Unable to save tasks on this device."); }
  }
}

function choose(title, message, options) {
  $("#actionTitle").textContent = title;
  $("#actions p").textContent = message;
  $("#actions div").replaceChildren(...options.map(([name, run, style]) => {
    const button = document.createElement("button");
    button.textContent = name;
    button.className = style || "";
    button.onclick = () => { actions.close(); run(); };
    return button;
  }));
  actions.showModal();
}

function localTime(ms) {
  return new Date(ms - new Date(ms).getTimezoneOffset()*60000).toISOString().slice(0,16);
}

function updateForm() {
  $("#save").disabled = !$("#title").value.trim();
  const selected = dates.filter(key => $("#" + key).checked);
  const past = selected.some(key => Date.parse($("#" + key + "At").value) <= Date.now());
  $("#hint").textContent = editing?.done ? "Reopen this task to resume future alerts." : past ? "Past dates won’t send an alert." :
    selected.length ? (native ? "You’ll get an alert at each selected time." : "Alerts are available in the iPhone app.") : "";
}

function edit(task) {
  editing = task;
  $("#editHeading").textContent = task ? "Edit task" : "New task";
  $("#save").textContent = task ? "Save" : "Add";
  $("#delete").hidden = !task;
  $("#title").value = task?.title ?? "";
  $("#notes").value = task?.notes ?? "";
  for (const key of dates) {
    const toggle = $("#" + key), input = $("#" + key + "At");
    toggle.checked = Boolean(task?.[key]);
    input.hidden = !toggle.checked;
    input.required = toggle.checked;
    input.value = task?.[key] ? localTime(task[key]) : "";
  }
  updateForm();
  editor.showModal();
  editor.scrollTop = 0;
  if (!task) $("#title").focus();
  else $("#editHeading").focus();
}

for (const key of dates) {
  $("#" + key).onchange = e => {
    const input = $("#" + key + "At");
    input.hidden = !e.target.checked;
    input.required = e.target.checked;
    if (!input.value) {
      const now = Date.now();
      const due = $("#due").checked && Date.parse($("#dueAt").value);
      let time = Math.ceil((now + 3600000)/900000)*900000;
      if (key === "check" && due > now + 60000) {
        time = due - Math.min(3600000, Math.ceil((due - now)/120000) * 60000);
      } else if (key === "due" && $("#check").checked) {
        time = Math.max(time, Date.parse($("#checkAt").value) + 3600000);
      }
      input.value = localTime(time);
    }
    updateForm();
    if (!input.hidden) input.scrollIntoView({block:"nearest"});
  };
}
$("form").oninput = updateForm;
$("form").onsubmit = e => {
  e.preventDefault();
  const title = $("#title").value.trim();
  if (!title) return;
  const item = editing || {id:crypto.randomUUID(), done:false};
  item.title = title;
  item.notes = $("#notes").value.trim();
  for (const key of dates) item[key] = $("#" + key).checked ? Date.parse($("#" + key + "At").value) : null;
  if (!editing) tasks.push(item);
  if (!visible(item)) filter = "all";
  editor.close();
  commit();
  if (!editing) $("#open").lastElementChild?.scrollIntoView({block:"nearest"});
};
$("#delete").onclick = () => choose("Delete task?", editing.title, [["Delete", () => {
  tasks = tasks.filter(task => task !== editing);
  editor.close();
  commit();
}, "danger"]]);
document.querySelectorAll(".cancel").forEach(button => button.onclick = () => button.closest("dialog").close());
$("#add").onclick = () => edit();
$("#completed").onclick = () => {
  $("#done").hidden = !$("#done").hidden;
  $("#completed").setAttribute("aria-expanded", !$("#done").hidden);
};
document.querySelectorAll("[data-filter]").forEach(button => button.onclick = () => {
  filter = button.dataset.filter;
  render();
  scrollArea.scrollTop = 0;
});

function warning(message) {
  $("#warning").textContent = message;
  $("#warning").hidden = !message;
}
function toast(message) {
  clearTimeout(toastTimer);
  $("#toast").textContent = message;
  $("#toast").hidden = false;
  toastTimer = setTimeout(() => $("#toast").hidden = true, 4500);
}
$("#warning").onclick = () => native?.postMessage({action:"settings"});
$("#live").onclick = () => {
  if (!native) return choose("Live Activity", "Open Daylist on iPhone to show tasks on your Lock Screen.", []);
  const hasTasks = tasks.some(t => !t.done);
  const start = ["Start Live Activity", () => native.postMessage({action:"start"}), "primary"];
  const stop = () => native.postMessage({action:"stop"});
  const add = ["Add task", () => edit(), "primary"];
  if (!hasTasks) {
    return choose("Live Activity", liveEnabled ? "Live will resume when you add a task." : "Add a task to get started.",
      liveEnabled ? [add, ["Turn off Live", stop]] : [add]);
  }
  if (active) {
    return choose("Live Activity", "Live restarts when you reopen Daylist after it expires. Stop here to turn it off. For an always-visible list, add the Daylist widget to your Lock Screen.", [["Stop Live Activity", stop, "primary"]]);
  }
  choose("Live Activity", "Show up to three task titles on your Lock Screen. After 8 hours, Live restarts the next time you open Daylist.",
    liveEnabled ? [start, ["Turn off Live", stop]] : [start]);
};

function openFromHost(id) {
  const item = id && tasks.find(t => t.id === id && !t.done);
  if (id && !item) return;
  filter = "all";
  render();
  scrollArea.scrollTop = 0;
  if (item) edit(item);
}

function openPendingReminder() {
  if (!loaded || !pendingReminder || editor.open || actions.open) return;
  const id = pendingReminder;
  pendingReminder = "";
  openFromHost(id);
}

// Dialog close fires after the current save/delete handler finishes updating tasks.
editor.addEventListener("close", openPendingReminder);
actions.addEventListener("close", openPendingReminder);

// The iPhone host owns the durable copy and all operating-system integrations.
window.daylist = {
  load(items) {
    tasks = items;
    render();
    $("main").inert = false;
    loaded = true;
    openPendingReminder();
  },
  status(isActive, message, enabled = isActive) {
    liveEnabled = enabled;
    active = isActive;
    $("#live").setAttribute("aria-pressed", active);
    warning(message);
  },
  toast,
  open(id) {
    // A list-only Live Activity tap must not displace a queued reminder.
    if (!id) {
      if (loaded && !editor.open && !actions.open && !pendingReminder) openFromHost("");
      return;
    }
    // Keep only the latest target. A duplicate for the visible editor needs no reopen.
    pendingReminder = editor.open && editing?.id === id ? "" : id;
    openPendingReminder();
  }
};
window.visualViewport?.addEventListener("resize", () => {
  const inset = Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop);
  document.documentElement.style.setProperty("--keyboard", inset + "px");
});
setInterval(render, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
if (native) native.postMessage({action:"load"});
else window.daylist.load(JSON.parse(localStorage.getItem(storageKey) || "[]"));
