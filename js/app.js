const WARNA_KONDISI = {
  "Cerah": "#e8a33d",
  "Cerah Berawan": "#d9b45c",
  "Berawan": "#8a97a5",
  "Berawan Tebal": "#67778a",
  "Udara Kabur": "#c9d4de",
  "Asap": "#a8a29a",
  "Kabut": "#c9d4de",
  "Hujan Ringan": "#2e6da4",
  "Hujan Sedang": "#14508c",
  "Hujan Lebat": "#0b2f52",
  "Hujan Petir": "#6b4fa1",
  "Hujan Lokal": "#4a90b8"
};
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

const state = {
  mode: "hari-ini",
  forecastDays: 3,
  wilayah: [],
  kotaUtama: [],
  terpilih: { n: "Kabupaten Banyumas", p: "Jawa Tengah", a: "33.02.26.1004", d: "Purwokerto Wetan", k: "Purwokerto Timur" },
  dataTerpilih: null,
  hujanPrakiraan: null,
  riwayat: null,
  pantai: null,
  live: false
};
const charts = {};

function warnaKondisi(desc) {
  return WARNA_KONDISI[desc] || "#8a97a5";
}
function warnaSuhu(t) {
  if (t < 24) return "#2e6da4";
  if (t < 28) return "#4a90b8";
  if (t < 31) return "#e8a33d";
  if (t < 34) return "#e07b1f";
  return "#c0271b";
}
function warnaHujan(mm) {
  if (!mm) return "#c9d4de";
  if (mm <= 5) return "#7fb0d6";
  if (mm <= 20) return "#2e6da4";
  if (mm <= 50) return "#14508c";
  return "#0b2f52";
}
function fmt(n, d) {
  return Number(n).toLocaleString("id-ID", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
}
function parseWaktu(w) {
  return new Date(w.replace(" ", "T"));
}
function slotSekarang(slots) {
  const now = new Date();
  let best = slots[0];
  let selisih = Infinity;
  slots.forEach(s => {
    const d = Math.abs(parseWaktu(s.w) - now);
    if (d < selisih) { selisih = d; best = s; }
  });
  return best;
}
function labelJam(w) {
  const d = parseWaktu(w);
  return String(d.getHours()).padStart(2, "0") + ".00";
}
function labelHari(w) {
  const d = parseWaktu(w);
  return HARI[d.getDay()] + ", " + d.getDate() + " " + BULAN[d.getMonth()];
}
function kunciHari(w) {
  return w.slice(0, 10);
}

async function ambilBMKG(adm4) {
  const r = await fetch("https://www.bmkg.go.id/publik/cuaca/" + adm4);
  if (!r.ok) throw new Error("BMKG " + r.status);
  const d = await r.json();
  const loc = d.lokasi;
  const slots = d.data[0].cuaca.flat().map(s => ({
    w: s.local_datetime, t: s.t, hu: s.hu, desc: s.weather_desc, ws: s.ws, wd: s.wd
  }));
  return {
    nama: loc.kotkab, adm4: loc.adm4, lat: loc.lat, lon: loc.lon,
    desa: loc.desa, kecamatan: loc.kecamatan, kotkab: loc.kotkab, provinsi: loc.provinsi, slots
  };
}
async function ambilHujanPrakiraan(lat, lon, hari) {
  const url = "https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lon +
    "&daily=precipitation_sum,temperature_2m_max,temperature_2m_min&hourly=weather_code&forecast_days=" + hari + "&timezone=auto";
  const r = await fetch(url);
  if (!r.ok) throw new Error("Open-Meteo " + r.status);
  const d = await r.json();
  if (d.error) throw new Error(d.reason || "Open-Meteo error");
  state.kodeCuaca = d.hourly ? d.hourly.weather_code : null;
  return d.daily;
}
async function ambilRiwayat(lat, lon, mulai, selesai) {
  const url = "https://archive-api.open-meteo.com/v1/archive?latitude=" + lat + "&longitude=" + lon +
    "&start_date=" + mulai + "&end_date=" + selesai +
    "&daily=precipitation_sum,temperature_2m_max,temperature_2m_min&timezone=auto";
  const r = await fetch(url);
  if (!r.ok) throw new Error("Open-Meteo " + r.status);
  const d = await r.json();
  if (d.error) throw new Error(d.reason || "Open-Meteo error");
  return d.daily;
}

function buatChart(id, config) {
  if (charts[id]) charts[id].destroy();
  charts[id] = new Chart(document.getElementById(id), config);
  return charts[id];
}
const skalaDasar = {
  grid: { color: "rgba(22,40,60,0.08)" },
  ticks: { font: { family: "'Open Sans', sans-serif", size: 12 }, color: "#44586e" }
};

function countUp(el, target) {
  const mulai = performance.now();
  const durasi = 700;
  function langkah(t) {
    const p = Math.min((t - mulai) / durasi, 1);
    el.textContent = Math.round(target * p);
    if (p < 1) requestAnimationFrame(langkah);
  }
  requestAnimationFrame(langkah);
}

async function muatPeringatan() {
  const box = document.getElementById("alert-box");
  try {
    const r = await fetch("https://www.bmkg.go.id/alerts/nowcast/id");
    if (!r.ok) throw new Error("nowcast " + r.status);
    const teks = await r.text();
    const xml = new DOMParser().parseFromString(teks, "text/xml");
    const items = [...xml.querySelectorAll("item")].map(it => ({
      judul: it.querySelector("title")?.textContent || "",
      deskripsi: it.querySelector("description")?.textContent || "",
      tautan: it.querySelector("link")?.textContent || ""
    }));
    const provinsi = state.terpilih.p.toLowerCase();
    const cocok = items.filter(it =>
      it.judul.toLowerCase().includes(provinsi) || it.deskripsi.toLowerCase().includes(provinsi));
    if (!cocok.length) { box.hidden = true; box.innerHTML = ""; return; }
    const isi = cocok.map(it => ringkasPeringatan(it)).filter(Boolean).join("");
    box.hidden = !isi;
    box.innerHTML = isi;
  } catch (e) {
    box.hidden = true;
  }
}

function ringkasPeringatan(it) {
  const teks = it.deskripsi.replace(/\s+/g, " ").trim();
  const pisah = teks.split(/khususnya di\s*/i);
  let daftar = "";
  if (pisah[1]) {
    const titik = pisah[1].indexOf(". ");
    daftar = (titik > 0 ? pisah[1].slice(0, titik) : pisah[1]).trim();
  }
  const wilayah = daftar ? daftar.split(",").map(s => s.trim().toUpperCase()).filter(Boolean) : [];
  const namaCek = [state.terpilih.k, state.terpilih.d, state.terpilih.n.replace(/^(Kabupaten|Kota)\s+/i, "")]
    .filter(Boolean).map(s => s.toUpperCase());
  const kena = wilayah.some(w => namaCek.includes(w));
  if (!kena) return "";
  const jenis = it.judul.replace(/\s+di\s+.*$/i, "").trim().toLowerCase();
  let html = "<strong>Peringatan " + jenis + " di " + state.terpilih.n + ".</strong>";
  if (it.tautan) html += ' <a href="' + it.tautan + '" target="_blank" rel="noopener">Detail peringatan</a>';
  return "<p>" + html + "</p>";
}

const IKON = {
  "Cerah": "☀️", "Cerah Berawan": "🌤️", "Berawan": "☁️", "Berawan Tebal": "☁️",
  "Hujan Ringan": "🌦️", "Hujan Sedang": "🌧️", "Hujan Lebat": "🌧️",
  "Hujan Petir": "⛈️", "Kabut": "🌫️"
};
function ikonCuaca(desc, jam) {
  if ((desc === "Cerah" || desc === "Cerah Berawan") && (jam >= 18 || jam < 5)) return "🌙";
  return IKON[desc] || "☁️";
}

function renderHero() {
  const d = state.dataTerpilih;
  if (!d) return;
  const now = slotSekarang(d.slots);
  const hariIni = d.slots.filter(s => kunciHari(s.w) === kunciHari(now.w));
  document.getElementById("hero-place").textContent = state.terpilih.n;
  document.getElementById("hero-sub").textContent =
    state.terpilih.p + " · perwakilan " + d.desa + ", " + d.kecamatan + " · " + labelHari(now.w) + " " + labelJam(now.w) + " waktu setempat";
  countUp(document.getElementById("hero-temp"), now.t);
  const cond = document.getElementById("hero-cond");
  const jamSekarang = parseWaktu(now.w).getHours();
  cond.textContent = ikonCuaca(now.desc, jamSekarang) + " " + now.desc;
  cond.style.color = "";
  document.getElementById("hero").className = "hero " + (
    now.desc.includes("Petir") || now.desc.includes("Lebat") ? "sky-storm" :
    now.desc.includes("Hujan") ? "sky-rain" :
    now.desc.includes("Berawan Tebal") || now.desc === "Kabut" ? "sky-grey" :
    jamSekarang >= 18 || jamSekarang < 5 ? "sky-night" :
    now.desc === "Cerah" ? "sky-clear" : "sky-cloudy");
  document.getElementById("hero-hu").textContent = now.hu + "%";
  document.getElementById("hero-wind").textContent = now.ws + " km/jam dari " + now.wd;
  const sisa = hariIni.filter(s => parseWaktu(s.w) >= parseWaktu(now.w));
  const pakai = sisa.length >= 4 ? hariIni : d.slots.slice(0, 8);
  const labelRentang = sisa.length >= 4 ? "hari ini" : "24 jam ke depan";
  document.getElementById("hero-min-label").textContent = "Terendah " + labelRentang;
  document.getElementById("hero-max-label").textContent = "Tertinggi " + labelRentang;
  document.getElementById("hero-min").textContent = Math.min(...pakai.map(s => s.t)) + "°C";
  document.getElementById("hero-max").textContent = Math.max(...pakai.map(s => s.t)) + "°C";
}

function renderStrip() {
  const d = state.dataTerpilih;
  const box = document.getElementById("hour-strip");
  if (!d) { box.innerHTML = ""; return; }
  const now = slotSekarang(d.slots);
  const batas = state.mode === "prakiraan" ? d.slots.length : 8;
  box.innerHTML = d.slots.slice(0, batas).map(s => {
    const aktif = s === now;
    return '<div class="hour-card' + (aktif ? " now" : "") + '">' +
      '<div class="hour">' + (aktif ? "Sekarang" : labelHari(s.w).split(",")[0] + " " + labelJam(s.w)) + "</div>" +
      '<div class="hour-icon">' + ikonCuaca(s.desc, parseWaktu(s.w).getHours()) + "</div>" +
      '<div class="hour-temp">' + s.t + "°</div>" +
      '<div class="hour-cond">' + s.desc + "</div>" +
      '<div class="hour-hu">Kelembapan ' + s.hu + "%</div></div>";
  }).join("");
}

const pluginPantai = {
  id: "pantai",
  beforeDatasetsDraw(chart) {
    if (!state.pantai) return;
    const { ctx, scales } = chart;
    ctx.save();
    const gambar = (rings, isi, garis) => {
      rings.forEach(ring => {
        ctx.beginPath();
        ring.forEach((pt, i) => {
          const x = scales.x.getPixelForValue(pt[0]);
          const y = scales.y.getPixelForValue(pt[1]);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.closePath();
        if (isi) { ctx.fillStyle = isi; ctx.fill(); }
        ctx.strokeStyle = garis;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      });
    };
    gambar(state.pantai.tetangga, "#eef1f4", "#c9d4de");
    gambar(state.pantai.indonesia, "#dbe5ee", "#9db4c8");
    ctx.restore();
  }
};

let petaLeaflet = null, lapisanPeta = null;
function renderPeta() {
  const titik = state.kotaUtama.map(k => ({ kota: k, slot: slotSekarang(k.slots) }));
  if (!petaLeaflet) {
    petaLeaflet = L.map("map-leaflet", { scrollWheelZoom: true }).fitBounds([[6.5, 94.5], [-11.5, 141.5]]);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: "&copy; OpenStreetMap"
    }).addTo(petaLeaflet);
    lapisanPeta = L.layerGroup().addTo(petaLeaflet);
  }
  lapisanPeta.clearLayers();
  if (state.dataTerpilih) {
    L.circleMarker([state.dataTerpilih.lat, state.dataTerpilih.lon], {
      radius: 16, color: "#14508c", weight: 2.5, fillColor: "#14508c", fillOpacity: 0.12
    }).bindTooltip(state.terpilih.n).addTo(lapisanPeta);
  }
  titik.forEach(t => {
    const penanda = L.circleMarker([t.kota.lat, t.kota.lon], {
      radius: 9, color: "#ffffff", weight: 1.5,
      fillColor: warnaKondisi(t.slot.desc), fillOpacity: 0.95
    }).bindPopup(t.kota.nama + ": " + t.slot.t + "°C, " + t.slot.desc + ", kelembapan " + t.slot.hu + "%");
    penanda.bindTooltip(t.kota.nama, { permanent: true, direction: "right", offset: [10, 0], className: "label-kota" });
    penanda.on("click", () => {
      const k = t.kota;
      const w = state.wilayah.find(x => x.a === k.adm4) ||
        { n: k.kotkab, p: k.provinsi, a: k.adm4, d: k.desa, k: k.kecamatan };
      pilihWilayah(w);
    });
    penanda.addTo(lapisanPeta);
  });
  setTimeout(() => petaLeaflet.invalidateSize(), 60);
  const hujan = titik.filter(t => t.slot.desc.includes("Hujan"));
  document.getElementById("map-caption").textContent =
    "Sedang hujan: " + hujan.length + " dari " + titik.length + " kota" +
    (hujan.length ? " (" + hujan.map(t => t.kota.nama).join(", ") + ")" : "") + ".";
}

function renderBatang() {
  const data = state.kotaUtama.map(k => ({ nama: k.nama, slot: slotSekarang(k.slots) }))
    .sort((a, b) => b.slot.t - a.slot.t);
  buatChart("bar-chart", {
    type: "bar",
    data: {
      labels: data.map(d => d.nama),
      datasets: [{
        label: "Suhu saat ini (°C)",
        data: data.map(d => d.slot.t),
        backgroundColor: data.map(d => warnaSuhu(d.slot.t))
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: {
        x: { ticks: { ...skalaDasar.ticks, autoSkip: false, maxRotation: 45, minRotation: 45 }, grid: { display: false } },
        y: { beginAtZero: true, suggestedMax: 36, title: { display: true, text: "Suhu (°C)" }, ticks: skalaDasar.ticks, grid: skalaDasar.grid }
      },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: ctx => data[ctx.dataIndex].slot.t + "°C, " + data[ctx.dataIndex].slot.desc + ", kelembapan " + data[ctx.dataIndex].slot.hu + "%" } }
      }
    }
  });
}

function renderDoughnut() {
  const hitung = {};
  state.kotaUtama.forEach(k => {
    const desc = slotSekarang(k.slots).desc;
    hitung[desc] = (hitung[desc] || 0) + 1;
  });
  const labels = Object.keys(hitung).sort((a, b) => hitung[b] - hitung[a]);
  buatChart("doughnut-chart", {
    type: "doughnut",
    data: {
      labels,
      datasets: [{ data: labels.map(l => hitung[l]), backgroundColor: labels.map(warnaKondisi), borderColor: "#ffffff", borderWidth: 2 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom", labels: { font: { family: "'Open Sans', sans-serif", size: 12 }, color: "#16283c" } },
        tooltip: { callbacks: { label: ctx => " " + ctx.parsed + " kota (" + fmt(ctx.parsed / state.kotaUtama.length * 100) + "%)" } }
      }
    }
  });
  document.getElementById("doughnut-note").textContent =
    labels[0] + " di " + hitung[labels[0]] + " dari " + state.kotaUtama.length + " kota.";
}

function renderGarisPrakiraan() {
  const d = state.dataTerpilih;
  if (!d) return;
  document.getElementById("line-title").textContent = "Suhu dan kelembapan";
  document.getElementById("line-note").textContent = "BMKG, per 3 jam.";
  buatChart("line-chart", {
    type: "line",
    data: {
      labels: d.slots.map(s => labelHari(s.w).split(",")[0].slice(0, 3) + " " + labelJam(s.w)),
      datasets: [
        { label: "Suhu (°C)", data: d.slots.map(s => s.t), borderColor: "#e07b1f", backgroundColor: "rgba(224,123,31,0.12)", fill: true, tension: 0.35, pointRadius: 2, yAxisID: "y" },
        { label: "Kelembapan (%)", data: d.slots.map(s => s.hu), borderColor: "#2e6da4", tension: 0.35, pointRadius: 2, yAxisID: "y1" },
        ...(state.banding ? [{
          label: "Suhu " + state.banding.nama + " (°C)",
          data: d.slots.map((s, i) => state.banding.slots[Math.min(i, state.banding.slots.length - 1)].t),
          borderColor: "#6b4fa1", borderDash: [6, 4], tension: 0.35, pointRadius: 0, yAxisID: "y"
        }] : [])
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      scales: {
        x: { ticks: { ...skalaDasar.ticks, maxTicksLimit: 9, maxRotation: 0 }, grid: { display: false } },
        y: { title: { display: true, text: "Suhu (°C)" }, ticks: skalaDasar.ticks, grid: skalaDasar.grid },
        y1: { position: "right", min: 0, max: 100, title: { display: true, text: "Kelembapan (%)" }, ticks: skalaDasar.ticks, grid: { drawOnChartArea: false } }
      },
      plugins: { legend: { position: "bottom", labels: { font: { family: "'Open Sans', sans-serif", size: 12 } } } }
    }
  });
}

function kategoriKodeCuaca(kode) {
  if (kode === 0) return "Cerah";
  if (kode === 1 || kode === 2) return "Cerah Berawan";
  if (kode === 3) return "Berawan";
  if (kode === 45 || kode === 48) return "Kabut";
  if ([51, 53, 55, 56, 57, 61, 80].includes(kode)) return "Hujan Ringan";
  if ([63, 81].includes(kode)) return "Hujan Sedang";
  if ([65, 66, 67, 82].includes(kode)) return "Hujan Lebat";
  if ([95, 96, 99].includes(kode)) return "Hujan Petir";
  return "Berawan";
}
function renderPieWilayah() {
  const hari = state.forecastDays;
  document.getElementById("pie-wilayah-title").textContent =
    "Kondisi cuaca " + hari + " hari ke depan";
  let daftar = [];
  if (hari === 3 && state.dataTerpilih) {
    daftar = state.dataTerpilih.slots.map(s => s.desc);
    document.getElementById("pie-wilayah-note").textContent = "BMKG, per 3 jam.";
  } else if (state.kodeCuaca) {
    daftar = state.kodeCuaca.slice(0, hari * 24).map(kategoriKodeCuaca);
    document.getElementById("pie-wilayah-note").textContent = "Open-Meteo, per jam.";
  }
  if (!daftar.length) {
    document.getElementById("pie-wilayah-note").textContent = "Data kondisi cuaca belum bisa diambil.";
    return;
  }
  const hitung = {};
  daftar.forEach(d => { hitung[d] = (hitung[d] || 0) + 1; });
  const labels = Object.keys(hitung).sort((a, b) => hitung[b] - hitung[a]);
  buatChart("pie-wilayah-chart", {
    type: "doughnut",
    data: {
      labels,
      datasets: [{ data: labels.map(l => hitung[l]), backgroundColor: labels.map(l => warnaKondisi(l)), borderColor: "#ffffff", borderWidth: 2 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom", labels: { font: { family: "'Open Sans', sans-serif", size: 12 },
          generateLabels(chart) {
            return chart.data.labels.map((l, i) => ({
              text: l + " " + Math.round(hitung[l] / daftar.length * 100) + "%",
              fillStyle: warnaKondisi(l), strokeStyle: "#ffffff", index: i
            }));
          } } },
        tooltip: { callbacks: { label: ctx => ctx.label + ": " + Math.round(ctx.parsed / daftar.length * 100) + "%" } }
      }
    }
  });
}

function renderHujanPrakiraan() {
  const h = state.hujanPrakiraan;
  const box = document.getElementById("section-rain");
  document.getElementById("rain-title").textContent = "Curah hujan " + state.forecastDays + " hari ke depan";
  if (!h) {
    document.querySelector("#section-rain .chart-box").hidden = true;
    document.getElementById("rain-note").textContent = "Data curah hujan Open-Meteo sedang tidak bisa diakses. Coba muat ulang beberapa saat lagi.";
    if (charts["rain-chart"]) { charts["rain-chart"].destroy(); delete charts["rain-chart"]; }
    return;
  }
  box.hidden = false;
  document.querySelector("#section-rain .chart-box").hidden = false;
  document.getElementById("rain-title").textContent = "Curah hujan " + state.forecastDays + " hari ke depan";
  const waktu = h.time.slice(0, state.forecastDays);
  const hujan = h.precipitation_sum.slice(0, state.forecastDays);
  const total = hujan.reduce((a, b) => a + (b || 0), 0);
  document.getElementById("rain-note").textContent =
    "Total " + fmt(total, 1) + " mm / " + state.forecastDays + " hari (Open-Meteo).";
  buatChart("rain-chart", {
    type: "bar",
    data: {
      labels: waktu.map(t => labelHari(t + " 00:00:00")),
      datasets: [{
        label: "Curah hujan (mm)",
        data: hujan,
        backgroundColor: hujan.map(warnaHujan)
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: {
        x: { ticks: { ...skalaDasar.ticks, maxRotation: 30 }, grid: { display: false } },
        y: { beginAtZero: true, title: { display: true, text: "Curah hujan (mm)" }, ticks: skalaDasar.ticks, grid: skalaDasar.grid }
      },
      plugins: { legend: { display: false } }
    }
  });
}

function renderTabelHarian() {
  const d = state.dataTerpilih;
  const tbody = document.querySelector("#daily-table tbody");
  if (!d) { tbody.innerHTML = ""; return; }
  const perHari = {};
  d.slots.forEach(s => {
    const k = kunciHari(s.w);
    (perHari[k] = perHari[k] || []).push(s);
  });
  const hujanPerHari = {};
  if (state.hujanPrakiraan) {
    state.hujanPrakiraan.time.forEach((t, i) => { hujanPerHari[t] = state.hujanPrakiraan.precipitation_sum[i]; });
  }
  tbody.innerHTML = Object.keys(perHari).sort().map(k => {
    const slots = perHari[k];
    const hitung = {};
    slots.forEach(s => { hitung[s.desc] = (hitung[s.desc] || 0) + 1; });
    const terbanyak = Object.keys(hitung).sort((a, b) => hitung[b] - hitung[a])[0];
    const huRata = slots.reduce((a, s) => a + s.hu, 0) / slots.length;
    const hujan = hujanPerHari[k];
    return "<tr><td>" + labelHari(k + " 00:00:00") + "</td><td>" + terbanyak + "</td>" +
      '<td class="num">' + Math.min(...slots.map(s => s.t)) + "°C</td>" +
      '<td class="num">' + Math.max(...slots.map(s => s.t)) + "°C</td>" +
      '<td class="num">' + fmt(huRata) + "%</td>" +
      '<td class="num">' + (hujan == null ? "–" : fmt(hujan, 1) + " mm") + "</td></tr>";
  }).join("");
}

function agregatRiwayat(daily) {
  const n = daily.time.length;
  if (n <= 92) {
    return {
      labels: daily.time.map(t => labelHari(t + " 00:00:00")),
      hujan: daily.precipitation_sum,
      suhuMax: daily.temperature_2m_max,
      perBulan: false
    };
  }
  const perBulan = {};
  daily.time.forEach((t, i) => {
    const k = t.slice(0, 7);
    if (!perBulan[k]) perBulan[k] = { hujan: 0, suhu: [], suhuMin: [], hari: 0 };
    perBulan[k].hujan += daily.precipitation_sum[i] || 0;
    if (daily.temperature_2m_max[i] != null) perBulan[k].suhu.push(daily.temperature_2m_max[i]);
    if (daily.temperature_2m_min[i] != null) perBulan[k].suhuMin.push(daily.temperature_2m_min[i]);
    perBulan[k].hari++;
  });
  const kunci = Object.keys(perBulan).sort();
  return {
    labels: kunci.map(k => BULAN[Number(k.slice(5, 7)) - 1] + " " + k.slice(0, 4)),
    hujan: kunci.map(k => Math.round(perBulan[k].hujan * 10) / 10),
    suhuMax: kunci.map(k => Math.round(perBulan[k].suhu.reduce((a, b) => a + b, 0) / perBulan[k].suhu.length * 10) / 10),
    suhuMin: kunci.map(k => Math.round(perBulan[k].suhuMin.reduce((a, b) => a + b, 0) / perBulan[k].suhuMin.length * 10) / 10),
    perBulan: true
  };
}

function renderSuhuRiwayat(daily, agg) {
  document.getElementById("line-title").textContent = "Suhu riwayat";
  document.getElementById("line-note").textContent = agg.perBulan
    ? "Per bulan, reanalisis ERA5 Open-Meteo."
    : "Per hari, reanalisis ERA5 Open-Meteo.";
  const suhuMin = agg.perBulan
    ? agg.suhuMin
    : daily.temperature_2m_min;
  buatChart("line-chart", {
    type: "line",
    data: {
      labels: agg.labels,
      datasets: [
        { label: "Suhu tertinggi (°C)", data: agg.suhuMax, borderColor: "#e07b1f", backgroundColor: "rgba(224,123,31,0.12)", fill: true, tension: 0.3, pointRadius: 2 },
        { label: "Suhu terendah (°C)", data: suhuMin, borderColor: "#2e6da4", tension: 0.3, pointRadius: 2 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      scales: {
        x: { ticks: { ...skalaDasar.ticks, maxTicksLimit: 12, maxRotation: 30 }, grid: { display: false } },
        y: { title: { display: true, text: "Suhu (°C)" }, ticks: skalaDasar.ticks, grid: skalaDasar.grid }
      },
      plugins: { legend: { position: "bottom", labels: { font: { family: "'Open Sans', sans-serif", size: 12 } } } }
    }
  });
}

function renderRiwayat() {
  const daily = state.riwayat;
  if (!daily) {
    document.getElementById("rain-title").textContent = "Curah hujan riwayat";
    document.getElementById("line-title").textContent = "Suhu riwayat";
    document.getElementById("rain-note").textContent = "Data riwayat Open-Meteo sedang tidak bisa diakses. Coba lagi beberapa saat lagi.";
    document.getElementById("notes-body").innerHTML = "<p>Data riwayat belum bisa diambil.</p>";
    return;
  }
  const agg = agregatRiwayat(daily);
  renderSuhuRiwayat(daily, agg);
  document.getElementById("rain-title").textContent = "Curah hujan riwayat";
  const total = daily.precipitation_sum.reduce((a, b) => a + (b || 0), 0);
  const hariHujan = daily.precipitation_sum.filter(v => v >= 1).length;
  document.getElementById("rain-note").textContent =
    "Total " + fmt(total, 1) + " mm / " + daily.time.length + " hari, " + hariHujan + " hari hujan.";
  buatChart("rain-chart", {
    type: "bar",
    data: {
      labels: agg.labels,
      datasets: [
        { type: "bar", label: "Curah hujan (mm)", data: agg.hujan, backgroundColor: agg.hujan.map(warnaHujan), yAxisID: "y" },
        { type: "line", label: agg.perBulan ? "Rata-rata suhu tertinggi (°C)" : "Suhu tertinggi (°C)", data: agg.suhuMax, borderColor: "#e07b1f", tension: 0.3, pointRadius: 2, yAxisID: "y1" }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      scales: {
        x: { ticks: { ...skalaDasar.ticks, maxTicksLimit: 12, maxRotation: 30 }, grid: { display: false } },
        y: { beginAtZero: true, title: { display: true, text: "Curah hujan (mm)" }, ticks: skalaDasar.ticks, grid: skalaDasar.grid },
        y1: { position: "right", title: { display: true, text: "Suhu (°C)" }, ticks: skalaDasar.ticks, grid: { drawOnChartArea: false } }
      },
      plugins: { legend: { position: "bottom", labels: { font: { family: "'Open Sans', sans-serif", size: 12 } } } }
    }
  });
  const kering = daily.precipitation_sum.filter(v => (v || 0) < 1).length;
  const hujanHari = daily.time.length - kering;
  document.getElementById("hujan-kering-note").textContent =
    hujanHari + " hari hujan, " + kering + " hari kering.";
  buatChart("hujan-kering-chart", {
    type: "doughnut",
    data: {
      labels: ["Hari hujan", "Hari kering"],
      datasets: [{ data: [hujanHari, kering], backgroundColor: ["#14508c", "#facc15"], borderColor: "#fff", borderWidth: 2 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: "bottom", labels: { font: { family: "'Open Sans', sans-serif", size: 12 } } } }
    }
  });
  document.querySelector("#tabel-riwayat tbody").innerHTML = agg.labels.map((label, i) =>
    "<tr><td>" + label + "</td>" +
    '<td class="num">' + fmt(agg.hujan[i], 1) + " mm</td>" +
    '<td class="num">' + fmt(agg.suhuMax[i], 1) + "°C</td>" +
    '<td class="num">' + fmt(agg.perBulan ? agg.suhuMin[i] : daily.temperature_2m_min[i], 1) + "°C</td></tr>"
  ).join("");
  const maks = Math.max(...daily.precipitation_sum.map(v => v || 0));
  const iMaks = daily.precipitation_sum.indexOf(maks);
  document.getElementById("notes-body").innerHTML =
    "<p>Selama rentang yang dipilih, hujan terlebat dalam sehari mencapai " + fmt(maks, 1) + " mm pada " +
    labelHari(daily.time[iMaks] + " 00:00:00") + ". Suhu tertinggi mencapai " +
    fmt(Math.max(...daily.temperature_2m_max.filter(v => v != null)), 1) + "°C dan suhu terendah " +
    fmt(Math.min(...daily.temperature_2m_min.filter(v => v != null)), 1) +
    "°C. Data riwayat ini dari reanalisis ERA5 Open-Meteo, jadi sifatnya perkiraan model untuk wilayah sekitar koordinat " +
    state.terpilih.n + ", bukan pengukuran stasiun di titik itu.</p>";
}

function renderRingkasan() {
  const strip = document.getElementById("summary-strip");
  if (state.mode === "riwayat" && state.riwayat) {
    const d = state.riwayat;
    const total = d.precipitation_sum.reduce((a, b) => a + (b || 0), 0);
    strip.innerHTML =
      "<span><strong>" + state.terpilih.n + "</strong></span>" +
      "<span>Total hujan <strong>" + fmt(total, 1) + " mm</strong></span>" +
      "<span><strong>" + d.time.length + " hari</strong> data</span>" +
      "<span>Suhu tertinggi <strong>" + fmt(Math.max(...d.temperature_2m_max.filter(v => v != null)), 1) + "°C</strong></span>";
    return;
  }
  if (!state.kotaUtama.length) { strip.innerHTML = ""; return; }
  const sekarang = state.kotaUtama.map(k => ({ nama: k.nama, slot: slotSekarang(k.slots) }));
  const terpanas = sekarang.reduce((a, b) => b.slot.t > a.slot.t ? b : a);
  const tersejuk = sekarang.reduce((a, b) => b.slot.t < a.slot.t ? b : a);
  const hujan = sekarang.filter(k => k.slot.desc.includes("Hujan")).length;
  strip.innerHTML =
    "<span>Terpanas <strong>" + terpanas.nama + " " + terpanas.slot.t + "°C</strong></span>" +
    "<span>Tersejuk <strong>" + tersejuk.nama + " " + tersejuk.slot.t + "°C</strong></span>" +
    "<span>Sedang hujan <strong>" + hujan + " dari " + sekarang.length + " kota</strong></span>" +
    "<span>Wilayah dipilih <strong>" + state.terpilih.n + "</strong></span>";
}

function renderCatatan() {
  if (state.mode === "riwayat") return;
  const sekarang = state.kotaUtama.map(k => ({ nama: k.nama, slot: slotSekarang(k.slots) }));
  const terpanas = sekarang.reduce((a, b) => b.slot.t > a.slot.t ? b : a);
  const lembap = sekarang.reduce((a, b) => b.slot.hu > a.slot.hu ? b : a);
  const hujan = sekarang.filter(k => k.slot.desc.includes("Hujan"));
  document.getElementById("notes-body").innerHTML =
    "<p>Paling panas sekarang " + terpanas.nama + ", " + terpanas.slot.t +
    "°C. Paling lembap " + lembap.nama + ", " + lembap.slot.hu + "%. " +
    (hujan.length
      ? "Lagi hujan di " + hujan.map(k => k.nama + " (" + k.slot.desc.toLowerCase() + ")").join(", ") + "."
      : "Tidak ada yang lagi hujan.") +
    "</p>";
}

function aturTampilanMode() {
  document.getElementById("forecast-controls").hidden = state.mode !== "prakiraan";
  document.getElementById("history-controls").hidden = state.mode !== "riwayat";
  document.getElementById("section-map").hidden = state.mode === "riwayat";
  document.getElementById("section-compare").hidden = state.mode === "riwayat";
  document.getElementById("section-doughnut").hidden = state.mode === "riwayat";
  document.getElementById("section-strip").hidden = state.mode === "riwayat";
  document.getElementById("section-daily").hidden = state.mode === "riwayat";
  document.getElementById("hero").hidden = state.mode === "riwayat";
  document.querySelector(".compare-row").hidden = state.mode === "riwayat";
  document.getElementById("section-pie-wilayah").hidden = state.mode === "riwayat";
  document.getElementById("baris-garis-pie").classList.toggle("satu-kolom", state.mode === "riwayat");
  document.getElementById("section-riwayat-extra").hidden = state.mode !== "riwayat";
  document.getElementById("grup-kota").hidden = state.mode === "riwayat";
  document.getElementById("grup-wilayah").textContent = state.terpilih.n;
  document.getElementById("strip-title").textContent =
    state.mode === "prakiraan" ? "Prakiraan per 3 jam, tiga hari ke depan" : "Prakiraan per 3 jam hari ini";
}

async function muatWilayahTerpilih() {
  try {
    state.dataTerpilih = await ambilBMKG(state.terpilih.a);
  } catch (e) {
    const cadangan = state.kotaUtama.find(k => k.adm4 === state.terpilih.a);
    if (cadangan) state.dataTerpilih = cadangan;
  }
  if (state.dataTerpilih) {
    try {
      state.hujanPrakiraan = await ambilHujanPrakiraan(state.dataTerpilih.lat, state.dataTerpilih.lon, 7);
    } catch (e) {
      state.hujanPrakiraan = null;
    }
  }
}

async function renderSemua() {
  aturTampilanMode();
  renderHero();
  renderStrip();
  if (state.mode !== "riwayat") {
    renderPeta();
    renderGarisPrakiraan();
    renderPieWilayah();
    renderHujanPrakiraan();
    renderTabelHarian();
  }
  if (state.mode !== "riwayat") {
    renderBatang();
    renderDoughnut();
  }
  if (state.mode === "riwayat") {
    await muatRiwayat();
    renderRiwayat();
  }
  renderRingkasan();
  renderCatatan();
}

function tanggalISO(d) {
  return d.toISOString().slice(0, 10);
}
async function muatRiwayat() {
  const mulai = document.getElementById("date-start").value;
  const selesai = document.getElementById("date-end").value;
  if (!state.dataTerpilih || !mulai || !selesai) return;
  document.getElementById("rain-note").textContent = "Mengambil data riwayat…";
  try {
    state.riwayat = await ambilRiwayat(state.dataTerpilih.lat, state.dataTerpilih.lon, mulai, selesai);
  } catch (e) {
    state.riwayat = null;
  }
}

function cariWilayah() {
  const input = document.getElementById("search-input");
  let w = state.pending;
  if (!w || w.n !== input.value.trim()) {
    const q = input.value.trim().toLowerCase();
    w = state.wilayah.find(x => x.n.toLowerCase() === q) ||
        state.wilayah.find(x => x.n.toLowerCase().includes(q.replace(/^(kabupaten|kota)\s+/, "")));
  }
  if (!w) {
    input.focus();
    document.getElementById("hero-cond").textContent = "Wilayah tidak ditemukan, periksa lagi namanya.";
    return;
  }
  state.pending = null;
  pilihWilayah(w);
}

async function lokasiSaya() {
  const status = document.getElementById("status-line");
  if (!navigator.geolocation) {
    if (status) status.textContent = "Browser ini tidak mendukung lokasi.";
    return;
  }
  const tombol = document.getElementById("locate-btn");
  if (tombol) { tombol.disabled = true; tombol.textContent = "Mencari…"; }
  const selesai = () => { if (tombol) { tombol.disabled = false; tombol.textContent = "Lokasi saya"; } };
  let beres = false;
  const pengaman = setTimeout(() => {
    if (beres) return;
    beres = true;
    selesai();
    if (status) status.textContent = "Lokasi tidak ketemu. Cari wilayahnya di kotak pencarian.";
  }, 8000);
  navigator.geolocation.getCurrentPosition(async pos => {
    if (beres) return;
    beres = true;
    clearTimeout(pengaman);
    const { latitude, longitude } = pos.coords;
    try {
      const r = await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=" + latitude + "&lon=" + longitude + "&zoom=8&accept-language=id");
      const d = await r.json();
      const a = d.address || {};
      const nama = (a.city || a.county || a.town || a.municipality || "").toLowerCase();
      const bersih = nama.replace(/^(kabupaten|kota)\s+/, "");
      const w = state.wilayah.find(x => x.n.toLowerCase().replace(/^(kabupaten|kota)\s+/, "") === bersih) ||
        state.wilayah.find(x => bersih && x.n.toLowerCase().includes(bersih));
      if (w) { pilihWilayah(w); selesai(); return; }
      throw new Error("tidak ketemu");
    } catch (e) {
      let terdekat = null, jarakMin = Infinity;
      state.kotaUtama.forEach(k => {
        const jarak = Math.hypot(k.lat - latitude, k.lon - longitude);
        if (jarak < jarakMin) { jarakMin = jarak; terdekat = k; }
      });
      if (terdekat) {
        const w = state.wilayah.find(x => x.a === terdekat.adm4) ||
          { n: terdekat.kotkab, p: terdekat.provinsi, a: terdekat.adm4, d: terdekat.desa, k: terdekat.kecamatan };
        pilihWilayah(w);
      }
    }
    selesai();
  }, () => {
    if (beres) return;
    beres = true;
    clearTimeout(pengaman);
    selesai();
    if (status) status.textContent = "Lokasi tidak diizinkan. Cari wilayahnya di kotak pencarian.";
  }, { timeout: 8000, maximumAge: 300000, enableHighAccuracy: false });
}

function simpanKeURL() {
  const p = new URLSearchParams();
  p.set("wilayah", state.terpilih.a);
  p.set("mode", state.mode);
  history.replaceState(null, "", "?" + p.toString());
}

async function pilihWilayah(w) {
  state.terpilih = w;
  document.getElementById("search-input").value = w.n;
  document.getElementById("search-results").hidden = true;
  document.getElementById("hero-cond").textContent = "Mengambil data " + w.n + "…";
  await muatWilayahTerpilih();
  simpanKeURL();
  renderSemua();
  muatPeringatan();
}

function pasangPencarian() {
  const input = document.getElementById("search-input");
  const hasil = document.getElementById("search-results");
  let aktif = -1;
  function tampilkan() {
    const q = input.value.trim().toLowerCase().replace(/^(kabupaten|kota)\s+/, "");
    if (q.length < 2) { hasil.hidden = true; return; }
    const alias = { "purwokerto": "Kabupaten Banyumas", "cibinong": "Kabupaten Bogor", "cikarang": "Kabupaten Bekasi", "soreang": "Kabupaten Bandung", "ungaran": "Kabupaten Semarang", "slawi": "Kabupaten Tegal", "kajen": "Kabupaten Pekalongan", "wonosari": "Kabupaten Gunungkidul", "wates": "Kabupaten Kulon Progo", "bantul": "Kabupaten Bantul", "sleman": "Kabupaten Sleman", "sidoarjo": "Kabupaten Sidoarjo", "gresik": "Kabupaten Gresik", "tuban": "Kabupaten Tuban", "banyuwangi": "Kabupaten Banyuwangi", "jember": "Kabupaten Jember", "kediri": "Kota Kediri", "blitar": "Kota Blitar", "madiun": "Kota Madiun", "mojokerto": "Kota Mojokerto", "pasuruan": "Kota Pasuruan", "probolinggo": "Kota Probolinggo", "cirebon": "Kota Cirebon", "sukabumi": "Kota Sukabumi", "tasikmalaya": "Kota Tasikmalaya", "magelang": "Kota Magelang", "pekalongan": "Kota Pekalongan", "tegal": "Kota Tegal", "salatiga": "Kota Salatiga", "surakarta": "Kota Surakarta", "solo": "Kota Surakarta", "depok": "Kota Depok", "bekasi": "Kota Bekasi", "bogor": "Kota Bogor", "tangerang": "Kota Tangerang", "batam": "Kota Batam", "dumai": "Kota Dumai", "lubuklinggau": "Kota Lubuk Linggau", "binjai": "Kota Binjai", "pematangsiantar": "Kota Pematang Siantar", "balikpapan": "Kota Balikpapan", "tarakan": "Kota Tarakan", "bitung": "Kota Bitung", "tomohon": "Kota Tomohon", "parepare": "Kota Pare Pare", "baubau": "Kota Bau Bau", "ternate": "Kota Ternate", "tidore": "Kota Tidore Kepulauan", "bima": "Kota Bima", "singkawang": "Kota Singkawang" };
    const cocok = state.wilayah
      .filter(w => w.n.toLowerCase().includes(q) || w.p.toLowerCase().includes(q) ||
        w.k.toLowerCase().includes(q) || w.d.toLowerCase().includes(q) ||
        (alias[q] && w.n === alias[q]))
      .slice(0, 12);
    aktif = -1;
    hasil.innerHTML = cocok.map((w, i) =>
      '<li data-i="' + i + '">' + w.n + " <small>" + w.p + "</small></li>").join("") ||
      "<li>Tidak ditemukan</li>";
    hasil.hidden = false;
    hasil.querySelectorAll("li[data-i]").forEach(li => {
      li.addEventListener("mousedown", () => {
        state.pending = cocok[Number(li.dataset.i)];
        input.value = state.pending.n;
        hasil.hidden = true;
        document.getElementById("search-btn").focus();
      });
    });
    hasil._cocok = cocok;
  }
  input.addEventListener("input", tampilkan);
  input.addEventListener("focus", tampilkan);
  input.addEventListener("blur", () => setTimeout(() => { hasil.hidden = true; }, 150));
  input.addEventListener("keydown", e => {
    const items = hasil.querySelectorAll("li[data-i]");
    if (!items.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      aktif = e.key === "ArrowDown" ? Math.min(aktif + 1, items.length - 1) : Math.max(aktif - 1, 0);
      items.forEach((li, i) => li.classList.toggle("active", i === aktif));
    } else if (e.key === "Enter" && aktif >= 0) {
      state.pending = hasil._cocok[aktif];
      input.value = state.pending.n;
      hasil.hidden = true;
      cariWilayah();
    } else if (e.key === "Escape") {
      hasil.hidden = true;
    }
  });
}

function pasangKontrol() {
  document.querySelectorAll("#mode-buttons button").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#mode-buttons button").forEach(b => b.classList.toggle("active", b === btn));
      state.mode = btn.dataset.mode;
      simpanKeURL();
      renderSemua();
    });
  });
  document.querySelectorAll("#forecast-days button").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#forecast-days button").forEach(b => b.classList.toggle("active", b === btn));
      state.forecastDays = Number(btn.dataset.days);
      renderPieWilayah();
      renderHujanPrakiraan();
    });
  });
  const akhir = new Date();
  akhir.setDate(akhir.getDate() - 5);
  const awal = new Date(akhir);
  awal.setDate(awal.getDate() - 29);
  document.getElementById("date-start").value = tanggalISO(awal);
  document.getElementById("date-end").value = tanggalISO(akhir);
  ["date-start", "date-end"].forEach(id => {
    const el = document.getElementById(id);
    el.min = "1940-01-01";
    el.max = tanggalISO(akhir);
  });
  ["date-start", "date-end"].forEach(id => {
    document.getElementById(id).addEventListener("change", async () => {
      await muatRiwayat();
      renderRiwayat();
      renderRingkasan();
    });
  });
  document.querySelectorAll("#history-presets button").forEach(btn => {
    btn.addEventListener("click", async () => {
      document.querySelectorAll("#history-presets button").forEach(b => b.classList.toggle("active", b === btn));
      const kini = new Date();
      kini.setDate(kini.getDate() - 5);
      let mulai, selesai = tanggalISO(kini);
      if (btn.dataset.preset === "30") {
        const d = new Date(kini); d.setDate(d.getDate() - 29); mulai = tanggalISO(d);
      } else if (btn.dataset.preset === "bulan") {
        mulai = selesai.slice(0, 8) + "01";
      } else if (btn.dataset.preset === "tahun") {
        mulai = selesai.slice(0, 5) + "01-01";
      } else {
        mulai = btn.dataset.preset + "-01-01";
        selesai = btn.dataset.preset + "-12-31";
      }
      document.getElementById("date-start").value = mulai;
      document.getElementById("date-end").value = selesai;
      await muatRiwayat();
      renderRiwayat();
      renderRingkasan();
    });
  });
  document.getElementById("search-btn").addEventListener("click", cariWilayah);
  document.getElementById("locate-btn").addEventListener("click", lokasiSaya);
  document.getElementById("compare-select").addEventListener("change", async e => {
    const kotaPilih = state.wilayah.find(k => k.n.toLowerCase() === e.target.value.trim().toLowerCase());
    const adm4 = kotaPilih ? kotaPilih.a : "";
    if (!adm4) { state.banding = null; renderGarisPrakiraan(); return; }
    const kota = state.kotaUtama.find(k => k.adm4 === adm4) || kotaPilih;
    try {
      const d = await ambilBMKG(adm4);
      state.banding = { ...d, nama: kota ? (kota.nama || kota.n) : d.kotkab };
    } catch (err) {
      state.banding = kota || null;
    }
    renderGarisPrakiraan();
  });
}

function pasangBandingkan(kota) {
  const input = document.getElementById("compare-select");
  const daftar = document.getElementById("compare-list");
  function tampilkan() {
    const q = input.value.trim().toLowerCase();
    const cocok = kota.filter(k => k.n.toLowerCase().includes(q) || k.p.toLowerCase().includes(q));
    daftar.innerHTML = cocok.map(k => '<li data-nama="' + k.n + '">' + k.n + " <small>" + k.p + "</small></li>").join("") ||
      "<li>Tidak ditemukan</li>";
    daftar.hidden = false;
    daftar.querySelectorAll("li[data-nama]").forEach(li => {
      li.addEventListener("mousedown", () => {
        input.value = li.dataset.nama;
        daftar.hidden = true;
        input.dispatchEvent(new Event("change"));
      });
    });
  }
  input.addEventListener("input", tampilkan);
  input.addEventListener("focus", tampilkan);
  input.addEventListener("blur", () => setTimeout(() => { daftar.hidden = true; }, 150));
}

async function mulai() {
  pasangKontrol();
  const [wilayah, cadangan, pantai] = await Promise.all([
    fetch("data/wilayah.json").then(r => r.json()),
    fetch("data/cadangan.json").then(r => r.json()),
    fetch("data/coastline.json").then(r => r.json())
  ]);
  state.wilayah = wilayah;
  state.pantai = pantai;
  state.kotaUtama = cadangan.kota;
  const params = new URLSearchParams(location.search);
  const dariURL = wilayah.find(w => w.a === params.get("wilayah"));
  if (dariURL) state.terpilih = dariURL;
  if (["hari-ini", "prakiraan", "riwayat"].includes(params.get("mode"))) {
    state.mode = params.get("mode");
    document.querySelectorAll("#mode-buttons button").forEach(b =>
      b.classList.toggle("active", b.dataset.mode === state.mode));
  }
  pasangBandingkan(state.wilayah);
  pasangPencarian();
  document.getElementById("search-input").value = state.terpilih.n;
  state.dataTerpilih = cadangan.kota.find(k => k.adm4 === state.terpilih.a) || cadangan.terpilih;
  renderSemua();
  try {
    const live = await Promise.all(cadangan.kota.map(k => ambilBMKG(k.adm4).then(d => ({ ...d, nama: k.nama }))));
    state.kotaUtama = live;
    state.live = true;
    const jam = new Date();
    document.getElementById("data-time").textContent =
      "Data BMKG diambil " + labelHari(tanggalISO(jam) + " 00:00:00") + " pukul " +
      String(jam.getHours()).padStart(2, "0") + "." + String(jam.getMinutes()).padStart(2, "0") + " waktu perangkatmu";
  } catch (e) {
    document.getElementById("data-time").textContent =
      "API BMKG tidak terjangkau, menampilkan data cadangan " + cadangan.diambil;
  }
  await muatWilayahTerpilih();
  renderSemua();
  muatPeringatan();
}

document.getElementById("hero").addEventListener("pointermove", e => {
  const r = e.currentTarget.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width - 0.5;
  const y = (e.clientY - r.top) / r.height - 0.5;
  e.currentTarget.style.setProperty("--geser-x", (x * 26) + "px");
  e.currentTarget.style.setProperty("--geser-y", (y * 12) + "px");
});
document.getElementById("hero").addEventListener("pointerleave", e => {
  e.currentTarget.style.setProperty("--geser-x", "0px");
  e.currentTarget.style.setProperty("--geser-y", "0px");
});

document.querySelectorAll(".chart-box canvas").forEach(c => {
  const bungkus = document.createElement("div");
  bungkus.className = "chart-scroll";
  c.parentNode.insertBefore(bungkus, c);
  bungkus.appendChild(c);
});

function bisaDitarik(el) {
  let aktif = false, x0 = 0, y0 = 0, kiri0 = 0, atas0 = 0;
  el.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch") return;
    aktif = true; x0 = e.clientX; y0 = e.clientY;
    kiri0 = el.scrollLeft; atas0 = el.scrollTop;
    el.classList.add("sedang-ditarik");
  });
  window.addEventListener("pointermove", e => {
    if (!aktif) return;
    el.scrollLeft = kiri0 - (e.clientX - x0);
    el.scrollTop = atas0 - (e.clientY - y0);
  });
  window.addEventListener("pointerup", () => {
    aktif = false;
    el.classList.remove("sedang-ditarik");
  });
}
document.querySelectorAll(".table-wrap, .chart-scroll, .chart-box, .hour-strip").forEach(bisaDitarik);

mulai();
