// =========================================================
// SmartWork Manager — démo statique (aucun backend)
// Toute la donnée vit en mémoire côté navigateur.
// =========================================================

const START_HOUR = "09:00"; // heure de référence
const GRACE_MINUTES = 10;   // tolérance avant "retard"

// Effectif attendu aujourd'hui (utilisé pour calculer les absents)
const ROSTER = [
  "Aïcha Ouédraogo", "Boureima Sawadogo", "Fatimata Kaboré", "Yacouba Traoré",
  "Salimata Bamogo", "Issa Compaoré", "Awa Zongo", "Rasmané Kaboré",
  "Mariam Sanou", "Adama Ilboudo"
];

// Employés en congé aujourd'hui (fixe, pour la démo)
const ON_LEAVE = new Set(["Mariam Sanou", "Adama Ilboudo"]);

// Historique de pointages déjà saisis (nom -> nombre de retards précédents,
// utilisé par l'heuristique d'anomalie)
const lateHistory = { "Fatimata Kaboré": 2 };

// Flotte mock
const FLEET = [
  { name: "Toyota Hilux — AB 1023", driver: "Boureima Sawadogo", km: "84 200 km", insuranceDays: 12, controlDays: 58, status: "circulation" },
  { name: "Renault Kangoo — AB 4471", driver: "Issa Compaoré", km: "51 900 km", insuranceDays: 140, controlDays: 25, status: "circulation" },
  { name: "Toyota Corolla — AB 2290", driver: "—", km: "22 300 km", insuranceDays: 210, controlDays: 190, status: "disponible" },
  { name: "Moto DT125 — AB 0087", driver: "Yacouba Traoré", km: "9 850 km", insuranceDays: 4, controlDays: 300, status: "maintenance" },
];

let pointages = []; // { name, role, time, status }

// ---------- helpers ----------
function toMinutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function computeStatus(time) {
  const diff = toMinutes(time) - toMinutes(START_HOUR);
  if (diff <= GRACE_MINUTES) return "ok";
  return "warn"; // en retard
}

function addPointage(name, role, time) {
  const status = computeStatus(time);
  pointages.unshift({ name: name.trim(), role: role.trim(), time, status });
  if (status === "warn") {
    lateHistory[name.trim()] = (lateHistory[name.trim()] || 0) + 1;
  }
  renderAll();
}

// ---------- rendering: stat cards ----------
function renderStats() {
  const present = pointages.length;
  const late = pointages.filter(p => p.status === "warn").length;
  const checkedNames = new Set(pointages.map(p => p.name));
  const absent = ROSTER.filter(n => !checkedNames.has(n) && !ON_LEAVE.has(n)).length;
  const leave = ON_LEAVE.size;
  const vehiclesOut = FLEET.filter(v => v.status === "circulation").length;
  const vehiclesFree = FLEET.filter(v => v.status === "disponible").length;

  const cards = [
    { label: "Présents", value: present, tone: "ok" },
    { label: "En retard", value: late, tone: "warn" },
    { label: "Absents", value: absent, tone: "bad" },
    { label: "En congé", value: leave, tone: "leave" },
    { label: "Véhicules en circulation", value: vehiclesOut, tone: "info" },
    { label: "Véhicules disponibles", value: vehiclesFree, tone: "ok" },
  ];

  const grid = document.getElementById("statGrid");
  grid.innerHTML = cards.map(c => `
    <div class="stat-card tone-${c.tone}">
      <span class="stat-label">${c.label}</span>
      <span class="stat-value">${String(c.value).padStart(2, "0")}</span>
    </div>
  `).join("");
}

// ---------- rendering: event board ----------
function renderEvents() {
  const board = document.getElementById("eventBoard");
  if (pointages.length === 0) {
    board.innerHTML = `<p class="empty-note">Aucun pointage enregistré pour l'instant. Ajoutez-en un à gauche.</p>`;
    return;
  }
  board.innerHTML = pointages.map(p => {
    const badgeClass = p.status === "ok" ? "ok" : "warn";
    const badgeText = p.status === "ok" ? "À l'heure" : "Retard";
    return `
      <div class="event-row">
        <span class="event-time">${p.time}</span>
        <span>
          <span class="event-name">${escapeHtml(p.name)}</span><br>
          <span class="event-role">${escapeHtml(p.role)}</span>
        </span>
        <span class="badge ${badgeClass}">${badgeText}</span>
      </div>
    `;
  }).join("");
}

// ---------- rendering: fleet ----------
function renderFleet() {
  const list = document.getElementById("fleetList");
  list.innerHTML = FLEET.map(v => {
    let badge = { cls: "info", text: "Disponible" };
    if (v.status === "circulation") badge = { cls: "ok", text: "En circulation" };
    if (v.status === "maintenance") badge = { cls: "bad", text: "Maintenance" };

    const urgent = v.insuranceDays <= 15 || v.controlDays <= 15;
    const alert = urgent
      ? `<div class="fleet-meta" style="color:var(--warn); margin-top:4px;">⚠ Document à renouveler sous ${Math.min(v.insuranceDays, v.controlDays)} j</div>`
      : "";

    return `
      <div class="fleet-row">
        <div class="fleet-top">
          <span class="fleet-name">${v.name}</span>
          <span class="badge ${badge.cls}">${badge.text}</span>
        </div>
        <div class="fleet-meta">Chauffeur : ${v.driver} · ${v.km}</div>
        ${alert}
      </div>
    `;
  }).join("");
}

// ---------- rendering: signal rail + anomaly heuristic ----------
function renderSignalRail() {
  const rail = document.getElementById("signalRail");
  const checkedNames = new Set(pointages.map(p => p.name));

  const dots = ROSTER.map(name => {
    let cls = "bad", label = "Absent";
    if (ON_LEAVE.has(name)) { cls = "leave"; label = "En congé"; }
    else if (checkedNames.has(name)) {
      const entry = pointages.find(p => p.name === name);
      cls = entry.status === "ok" ? "ok" : "warn";
      label = entry.status === "ok" ? "À l'heure" : "Retard";
    }
    return `<span class="signal-dot"><span class="dot ${cls}"></span>${escapeHtml(name)} — ${label}</span>`;
  }).join("");

  rail.innerHTML = dots;

  // Heuristique "IA" simple : signale les employés en retard récurrent
  const repeatOffenders = Object.entries(lateHistory).filter(([, n]) => n >= 2).map(([n]) => n);
  const note = document.getElementById("anomalyNote");
  if (repeatOffenders.length > 0) {
    note.hidden = false;
    note.textContent = `Détection automatique : ${repeatOffenders.join(", ")} cumule au moins 2 retards récents — tendance à surveiller.`;
  } else {
    note.hidden = true;
  }
}

function renderAll() {
  renderStats();
  renderEvents();
  renderFleet();
  renderSignalRail();
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// ---------- clock ----------
function tickClock() {
  const now = new Date();
  document.getElementById("clockTime").textContent = now.toLocaleTimeString("fr-FR");
  document.getElementById("clockDate").textContent = now.toLocaleDateString("fr-FR", {
    weekday: "long", day: "numeric", month: "long"
  });
}

// ---------- form handlers ----------
document.getElementById("quickForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("qName").value;
  const role = document.getElementById("qRole").value;
  const time = document.getElementById("qTime").value;
  if (!name || !role || !time) return;
  addPointage(name, role, time);
  e.target.reset();
});

document.getElementById("bulkBtn").addEventListener("click", () => {
  const raw = document.getElementById("bulkInput").value.trim();
  if (!raw) return;
  raw.split("\n").forEach(line => {
    const parts = line.split(",").map(s => s.trim());
    if (parts.length < 3) return;
    const [name, role, time] = parts;
    if (!/^\d{1,2}:\d{2}$/.test(time)) return;
    addPointage(name, role, time);
  });
  document.getElementById("bulkInput").value = "";
});

// ---------- init ----------
tickClock();
setInterval(tickClock, 1000);
renderAll();
