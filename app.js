
const STORAGE_KEY = "nomihodai-log-visits-v1";

const sampleVisits = [
  { id: 1, shopName: "魚金", visitDate: "2026-12-30", area: "池袋", genre: "海鮮", rating: 5, memo: "刺身が美味しかった。日本酒の種類も豊富。" },
  { id: 2, shopName: "鳥貴族", visitDate: "2026-12-27", area: "赤羽", genre: "焼き鳥", rating: 4, memo: "焼き鳥とハイボールでゆっくり。" },
  { id: 3, shopName: "魚金", visitDate: "2026-12-20", area: "池袋", genre: "海鮮", rating: 5, memo: "前回気になったメニューを注文。" }
];

let visits = loadVisits();
let rating = 0;
let editingVisitId = null;
let selectedShopKey = null;
let selectedPhoto = "";

const $ = id => document.getElementById(id);
const dialog = $("visitDialog");

const views = {
  home: $("homeView"),
  history: $("historyView"),
  shops: $("shopsView"),
  stats: $("statsView")
};

function loadVisits() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : sampleVisits;
  } catch {
    return sampleVisits;
  }
}

function saveVisits() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(visits));
}

// バックアップを書き出す
function exportBackup() {
  const backupData = {
    app: "Nomihodai Log",
    version: 1,
    exportedAt: new Date().toISOString(),
    visits: visits
  };

  const blob = new Blob(
    [JSON.stringify(backupData, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  const today = new Date().toLocaleDateString("sv-SE");

  link.href = url;
  link.download = `nomihodai-log-backup-${today}.json`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);

  showToast("バックアップを保存しました");
}

// バックアップファイルを読み込む
function importBackup() {
  const file = $("importBackup").files[0];

  if (!file) {
    showToast("バックアップファイルを選択してください");
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const backupData = JSON.parse(reader.result);

      // ファイルの形式を確認
      if (
        backupData.app !== "Nomihodai Log" ||
        backupData.version !== 1 ||
        !Array.isArray(backupData.visits)
      ) {
        throw new Error("バックアップ形式が正しくありません");
      }

      // 記録データの最低限の確認
      const isValid = backupData.visits.every(v =>
        v &&
        typeof v.id === "number" &&
        typeof v.shopName === "string" &&
        typeof v.visitDate === "string"
      );

      if (!isValid) {
        throw new Error("記録データに不正な内容があります");
      }

      const confirmed = confirm(
        `バックアップには${backupData.visits.length}件の記録があります。\n現在の記録を置き換えて復元しますか？`
      );

      if (!confirmed) return;

      // 現在の記録をバックアップ
      const previousVisits = visits;

      try {
        visits = backupData.visits;
        saveVisits();
      } catch (error) {
        visits = previousVisits;
        throw error;
      }

      // 画面を更新
      selectedShopKey = null;
      $("shopSearch").value = "";
      $("shopDetailPanel").classList.add("hidden");
      $("shopsListPanel").classList.remove("hidden");

      render();

      showToast("バックアップを復元しました");

    } catch (error) {
      console.error(error);
      showToast("復元できませんでした。ファイルを確認してください");
    }
  };

  reader.onerror = () => {
    showToast("ファイルの読み込みに失敗しました");
  };

  reader.readAsText(file);
}

function formatDate(value) {
  const d = new Date(`${value}T00:00:00`);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

function sortedVisits(items = visits) {
  return [...items].sort(
    (a, b) => b.visitDate.localeCompare(a.visitDate) || b.id - a.id
  );
}

function uniqueShops(items) {
  return new Map(
    items.map(v => [
      v.shopName.trim().toLocaleLowerCase(),
      v.shopName.trim()
    ])
  );
}

function createVisitItem(visit) {
  const item = document.createElement("article");
  item.className = "visit-item";

  const thumb = document.createElement("div");
  thumb.className = "food-thumb";

  if (visit.photo) {
    const photo = document.createElement("img");
    photo.src = visit.photo;
    photo.alt = `${visit.shopName}の写真`;
    thumb.append(photo);
    thumb.classList.add("has-photo");
    photo.addEventListener("click", event => {
      event.stopPropagation();

      $("largePhoto").src = visit.photo;
      photoDialog.showModal();
    });

  } else {
    thumb.textContent =
      visit.genre === "海鮮" ? "◒" :
        visit.genre === "焼き鳥" ? "⌁" : "✳";
  }

  const info = document.createElement("div");
  info.className = "visit-info";

  const name = document.createElement("strong");
  name.textContent = visit.shopName;

  const meta = document.createElement("div");
  meta.className = "visit-meta";
  meta.textContent =
    [visit.area, visit.genre].filter(Boolean).join(" ・ ") || "エリア未登録";

  const stars = document.createElement("div");
  stars.className = "stars";
  stars.textContent =
    "★".repeat(visit.rating || 0) +
    "☆".repeat(5 - (visit.rating || 0));

  info.append(name, meta, stars);

  if (visit.memo) {
    const memo = document.createElement("p");
    memo.className = "visit-memo";
    memo.textContent = visit.memo;
    info.append(memo);
  }

  const actions = document.createElement("div");
  actions.className = "visit-actions";

  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.className = "edit-button";
  editButton.textContent = "編集";
  editButton.addEventListener("click", () => editVisit(visit.id));

  actions.append(editButton);
  info.append(actions);

  const date = document.createElement("div");
  date.className = "visit-date";
  date.textContent = formatDate(visit.visitDate);

  item.append(thumb, info, date);

  return item;
}

function renderHome() {
  const year = new Date().getFullYear();
  const yearVisits = visits.filter(
    v => v.visitDate.startsWith(String(year))
  );

  $("summaryYear").textContent = year;
  $("visitCount").textContent = yearVisits.length;
  $("shopCount").textContent = uniqueShops(yearVisits).size;
  $("dayCount").textContent =
    new Set(yearVisits.map(v => v.visitDate)).size;

  const list = $("visitList");
  list.replaceChildren();

  const recent = sortedVisits().slice(0, 6);

  $("emptyState").classList.toggle("hidden", recent.length > 0);
  recent.forEach(v => list.append(createVisitItem(v)));
}

function renderHistory() {
  const select = $("historyYear");
  const current = select.value || "all";

  const years = [
    ...new Set(visits.map(v => v.visitDate.slice(0, 4)))
  ].sort().reverse();

  select.innerHTML =
    '<option value="all">すべて</option>' +
    years.map(y => `<option value="${y}">${y}年</option>`).join("");

  select.value = years.includes(current) ? current : "all";

  const filtered = sortedVisits(
    select.value === "all"
      ? visits
      : visits.filter(v => v.visitDate.startsWith(select.value))
  );

  const list = $("allVisitList");
  list.replaceChildren();

  $("historyEmpty").classList.toggle("hidden", filtered.length > 0);
  filtered.forEach(v => list.append(createVisitItem(v)));
}


function renderShopDetail(key) {
  const shopVisits = sortedVisits(
    visits.filter(v =>
      v.shopName.trim().toLocaleLowerCase() === key
    )
  );

  if (shopVisits.length === 0) {
    selectedShopKey = null;
    $("shopsListPanel").classList.remove("hidden");
    $("shopDetailPanel").classList.add("hidden");
    return;
  }

  const latest = shopVisits[0];

  const savedAddress = shopVisits.find(
    visit => visit.address && visit.address.trim()
  )?.address || "";

  const mapQuery = savedAddress ||
    [latest.shopName, latest.area].filter(Boolean).join(" ");

  const encodedQuery = encodeURIComponent(mapQuery);

  const mapFrame = document.createElement("iframe");
  mapFrame.src = `https://www.google.com/maps?q=${encodedQuery}&output=embed`;
  mapFrame.title = `${latest.shopName}の地図`;
  mapFrame.loading = "lazy";
  mapFrame.referrerPolicy = "no-referrer-when-downgrade";
  mapFrame.allowFullscreen = true;

  $("shopMap").replaceChildren(mapFrame);

  $("shopAddressText").textContent =
    savedAddress || `検索場所：${mapQuery}`;

  $("openGoogleMaps").href =
    `https://www.google.com/maps/search/?api=1&query=${encodedQuery}`;

  $("detailShopName").textContent = latest.shopName;
  $("detailShopMeta").textContent =
    [latest.area, latest.genre].filter(Boolean).join(" ・ ") ||
    "詳細未登録";

  $("detailVisitCount").textContent =
    `${shopVisits.length}回`;

  const ratings = shopVisits
    .map(v => Number(v.rating))
    .filter(v => v > 0);

  $("detailAverageRating").textContent = ratings.length
    ? `★ ${(ratings.reduce((sum, v) => sum + v, 0) / ratings.length).toFixed(1)}`
    : "-";

  const list = $("detailVisitList");
  list.replaceChildren();

  $("detailEmpty").classList.toggle(
    "hidden",
    shopVisits.length > 0
  );

  shopVisits.forEach(v => {
    const item = createVisitItem(v);

    const date = item.querySelector(".visit-date");
    if (date) {
      date.textContent = formatDate(v.visitDate);
    }

    list.append(item);
  });

  $("shopsListPanel").classList.add("hidden");
  $("shopDetailPanel").classList.remove("hidden");
}

// 住所から座標を取得する
const GEO_CACHE_KEY = "dine-log-geocode-cache-v1";

let shopMarkers = null;
let lastGeocodeRequestAt = 0;

async function geocodeAddress(address) {
  const cache = JSON.parse(
    localStorage.getItem(GEO_CACHE_KEY) || "{}"
  );

  if (cache[address]) {
    return cache[address];
  }

  // 検索間隔を1秒以上空ける
  const wait = Math.max(
    0,
    1100 - (Date.now() - lastGeocodeRequestAt)
  );

  if (wait > 0) {
    await new Promise(resolve => setTimeout(resolve, wait));
  }

  lastGeocodeRequestAt = Date.now();

  const url = new URL(
    "https://nominatim.openstreetmap.org/search"
  );

  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "jp");
  url.searchParams.set("q", address);

  try {
    const response = await fetch(url);

    if (!response.ok) return null;

    const results = await response.json();

    if (!results.length) return null;

    const location = {
      lat: Number(results[0].lat),
      lon: Number(results[0].lon)
    };

    cache[address] = location;

    localStorage.setItem(
      GEO_CACHE_KEY,
      JSON.stringify(cache)
    );

    return location;

  } catch (error) {
    console.error("住所検索に失敗しました:", error);
    return null;
  }
}

// 登録済みのお店を地図上に表示する
async function renderAllShopsOnMap() {
  if (!allShopsMap) return;

  if (!shopMarkers) {
    shopMarkers = L.layerGroup().addTo(allShopsMap);
  }

  shopMarkers.clearLayers();

  const visits = sortedVisits();
  const shopMapData = new Map();

  //一時追加
  console.log("訪問データ:", visits);
  console.log("住所登録済み:", visits.filter(v => v.address));

  // 同じお店の訪問記録をまとめる
  visits.forEach(visit => {
    const key = visit.shopName.trim().toLocaleLowerCase();

    if (!key) return;

    if (!shopMapData.has(key)) {
      shopMapData.set(key, {
        name: visit.shopName,
        address: "",
        count: 0
      });
    }

    const shop = shopMapData.get(key);
    shop.count++;

    if (!shop.address && visit.address) {
      shop.address = visit.address.trim();
    }
  });

  const bounds = [];

  // 住所を座標に変換してピンを配置
  for (const shop of shopMapData.values()) {
    if (!shop.address) continue;

    const location = await geocodeAddress(shop.address);

    if (!location) continue;

    const marker = L.marker([
      location.lat,
      location.lon
    ]).addTo(shopMarkers);

    const popup = document.createElement("div");
    const name = document.createElement("strong");
    const count = document.createElement("p");

    name.textContent = shop.name;
    count.textContent = `訪問回数：${shop.count}回`;

    popup.append(name, count);
    marker.bindPopup(popup);

    bounds.push([location.lat, location.lon]);
  }

  // ピンがある範囲に地図を合わせる
  if (bounds.length > 0) {
    allShopsMap.fitBounds(bounds, {
      padding: [30, 30],
      maxZoom: 15
    });
  }
}

function renderShops() {
  const groups = new Map();

  sortedVisits().forEach(v => {
    const key = v.shopName.trim().toLocaleLowerCase();

    if (!groups.has(key)) {
      groups.set(key, {
        name: v.shopName.trim(),
        visits: [],
        area: v.area,
        genre: v.genre
      });
    }

    groups.get(key).visits.push(v);
  });

  // 検索キーワードを取得
  const searchWord = $("shopSearch").value.trim().toLocaleLowerCase();

  // 店名またはエリアで絞り込む
  const filteredShops = [...groups.values()].filter(shop => {
    const name = shop.name.toLocaleLowerCase();
    const area = (shop.area || "").toLocaleLowerCase();

    return name.includes(searchWord) || area.includes(searchWord);
  });

  // 並び替え
  const sortType = $("shopSort").value;

  filteredShops.sort((a, b) => {
    if (sortType === "count") {
      return b.visits.length - a.visits.length;
    }

    if (sortType === "name") {
      return a.name.localeCompare(b.name, "ja");
    }

    // 最近訪問した順
    const latestA = a.visits[0].visitDate;
    const latestB = b.visits[0].visitDate;

    return latestB.localeCompare(latestA);
  });

  $("registeredShopCount").textContent = `${groups.size}店舗`;

  const list = $("shopList");
  list.replaceChildren();

  // 検索結果がない場合の表示
  $("shopsEmpty").classList.toggle("hidden", filteredShops.length > 0);

  if (filteredShops.length === 0 && searchWord) {
    $("shopsEmpty").textContent = "該当するお店がありません。";
  } else {
    $("shopsEmpty").textContent = "お店を記録すると、ここに一覧表示されます。";
  }

  filteredShops.forEach(shop => {
    const card = document.createElement("article");
    card.className = "shop-card";

    const thumb = document.createElement("div");
    thumb.className = "food-thumb";
    thumb.textContent = "✳";

    const info = document.createElement("div");
    info.className = "shop-card-info";

    const name = document.createElement("strong");
    name.textContent = shop.name;

    const meta = document.createElement("small");
    meta.textContent =
      [shop.area, shop.genre].filter(Boolean).join(" ・ ") ||
      "詳細未登録";

    // 平均評価を計算（評価が0より大きい記録のみ対象）
    const ratedVisits = shop.visits.filter(
      visit => Number(visit.rating) > 0
    );

    const averageRating = ratedVisits.length
      ? (
        ratedVisits.reduce(
          (total, visit) => total + Number(visit.rating),
          0
        ) / ratedVisits.length
      ).toFixed(1)
      : null;

    const rating = document.createElement("small");

    if (averageRating !== null) {
      rating.className = "shop-average-rating";
      rating.textContent = `★ ${averageRating}`;
    }

    const count = document.createElement("div");
    count.className = "shop-visits";
    count.innerHTML = `<strong>${shop.visits.length}回</strong><br>訪問`;

    if (averageRating !== null) {
      info.append(name, meta, rating);
    } else {
      info.append(name, meta);
    }

    // 来店記録追加ボタン
    const addButton = document.createElement("button");
    addButton.type = "button";
    addButton.className = "add-visit-button";
    addButton.textContent = "＋ 来店記録を追加";

    addButton.addEventListener("click", event => {
      event.stopPropagation();
      openDialogForShop(shop);
    });

    // 店舗カードの構成
    const cardContent = document.createElement("div");
    cardContent.className = "shop-card-content";

    cardContent.append(info, addButton);
    card.append(thumb, cardContent, count);

    // カードをクリックすると店舗詳細へ
    card.style.cursor = "pointer";
    card.addEventListener("click", () => {
      selectedShopKey = shop.name.trim().toLocaleLowerCase();
      renderShopDetail(selectedShopKey);
    });

    list.append(card);

  });

  // 店舗詳細を表示中なら、編集後の内容に更新する
  if (selectedShopKey) {
    renderShopDetail(selectedShopKey);
  }
}

function renderStats() {
  const year = new Date().getFullYear();
  const data = visits.filter(
    v => v.visitDate.startsWith(String(year))
  );

  $("statsYearTitle").textContent = `${year}年`;
  $("statsVisits").textContent = data.length;
  $("statsShops").textContent = uniqueShops(data).size;

  const months = Array.from({ length: 12 }, (_, i) => ({
    label: `${i + 1}月`,
    count: data.filter(
      v => Number(v.visitDate.slice(5, 7)) === i + 1
    ).length
  }));

  const max = Math.max(1, ...months.map(m => m.count));

  $("monthlyStats").innerHTML = months.map(m => `
    <div class="bar-row">
      <span>${m.label}</span>
      <div class="bar-track">
        <div class="bar-fill" style="width:${m.count / max * 100}%"></div>
      </div>
      <strong>${m.count}</strong>
    </div>
  `).join("");

  const genres = new Map();

  data.forEach(v => {
    const g = v.genre || "未分類";
    genres.set(g, (genres.get(g) || 0) + 1);
  });

  const entries = [...genres].sort((a, b) => b[1] - a[1]);

  $("genreStats").innerHTML = entries.length
    ? entries.map(([g, n]) => `
        <div class="genre-row">
          <span>${escapeHtml(g)}</span>
          <strong>${n}回</strong>
        </div>
      `).join("")
    : '<p class="muted">まだ集計できる記録がありません。</p>';
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

function render() {
  renderHome();
  renderHistory();
  renderShops();
  renderStats();
}

function showView(name) {
  Object.entries(views).forEach(([key, el]) => {
    el.classList.toggle("hidden", key !== name);
  });

  document.querySelectorAll(".nav-item[data-tab]").forEach(b => {
    b.classList.toggle("active", b.dataset.tab === name);
  });

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setRating(value) {
  rating = value;

  document.querySelectorAll(".star-picker button").forEach(b => {
    b.classList.toggle(
      "selected",
      Number(b.dataset.star) <= value
    );
  });
}

function resetDialog() {
  editingVisitId = null;
  $("visitForm").reset();
  selectedPhoto = "";
  $("visitPhoto").value = "";
  $("photoPreview").classList.add("hidden");
  $("previewImage").src = "";

  $("visitDate").value = new Date().toLocaleDateString("sv-SE");

  $("saveVisit").textContent = "この訪問を保存する";
  $("deleteVisit").classList.add("hidden");

  setRating(0);
}

function openDialog() {
  resetDialog();
  $("visitDialogTitle").textContent = "訪問を記録";
  dialog.showModal();
  $("shopName").focus();
}

// お店一覧から来店記録を追加する
function openDialogForShop(shop) {
  resetDialog();

  // 既存のお店情報を自動入力
  $("shopName").value = shop.name;
  $("area").value = shop.area || "";
  $("genre").value = shop.genre || "";

  // 登録済みの住所があれば引き継ぐ
  const previousVisit = shop.visits.find(
    v => v.address && v.address.trim()
  );

  $("address").value = previousVisit
    ? previousVisit.address
    : "";

  $("visitDialogTitle").textContent = "来店記録を追加";

  dialog.showModal();
}

$("shopName").addEventListener("blur", () => {
  const shopName = $("shopName").value.trim().toLocaleLowerCase();

  if (!shopName || $("address").value.trim()) return;

  const previousVisit = sortedVisits().find(v =>
    v.shopName.trim().toLocaleLowerCase() === shopName &&
    v.address && v.address.trim()
  );

  if (previousVisit) {
    $("address").value = previousVisit.address;
  }
});

function editVisit(id) {
  const visit = visits.find(v => v.id === id);
  if (!visit) return;

  editingVisitId = id;

  $("shopName").value = visit.shopName;
  $("visitDate").value = visit.visitDate;
  $("area").value = visit.area || "";
  $("address").value = visit.address || "";
  $("genre").value = visit.genre || "";
  $("memo").value = visit.memo || "";
  selectedPhoto = visit.photo || "";

  if (selectedPhoto) {
    $("previewImage").src = selectedPhoto;
    $("photoPreview").classList.remove("hidden");
  } else {
    $("photoPreview").classList.add("hidden");
    $("previewImage").src = "";
  }

  $("visitPhoto").value = "";
  setRating(visit.rating || 0);

  $("visitDialogTitle").textContent = "訪問記録を編集";
  $("saveVisit").textContent = "変更を保存する";
  $("deleteVisit").classList.remove("hidden");

  dialog.showModal();
  $("shopName").focus();
}

function deleteVisit() {
  if (editingVisitId === null) return;

  const visit = visits.find(v => v.id === editingVisitId);
  if (!visit) return;

  if (!confirm(`「${visit.shopName}」の訪問記録を削除しますか？`)) {
    return;
  }

  visits = visits.filter(v => v.id !== editingVisitId);

  saveVisits();
  render();
  dialog.close();

  showToast("訪問記録を削除しました");
}

// 写真を読み込んで縮小する
function loadPhoto(file) {
  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    const image = new Image();

    image.onload = () => {
      const maxSize = 1200;

      let width = image.width;
      let height = image.height;

      // 長い辺が1200pxを超える場合は縮小
      if (width > maxSize || height > maxSize) {
        const scale = maxSize / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0, width, height);

      // JPEG形式に変換して容量を抑える
      selectedPhoto = canvas.toDataURL("image/jpeg", 0.75);

      $("previewImage").src = selectedPhoto;
      $("photoPreview").classList.remove("hidden");
    };

    image.onerror = () => {
      showToast("この画像は読み込めませんでした");
    };

    image.src = reader.result;
  };

  reader.onerror = () => {
    showToast("写真の読み込みに失敗しました");
  };

  reader.readAsDataURL(file);
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");

  window.setTimeout(() => toast.classList.remove("show"), 2200);
}

// イベント設定
$("exportBackup").addEventListener("click", exportBackup);

$("importBackupButton").addEventListener("click", importBackup);

// 写真拡大表示
const photoDialog = $("photoDialog");

$("closePhoto").addEventListener("click", () => {
  photoDialog.close();
});

photoDialog.addEventListener("click", event => {
  if (event.target === photoDialog) {
    photoDialog.close();
  }
});

$("visitPhoto").addEventListener("change", event => {
  const file = event.target.files[0];

  if (file) {
    loadPhoto(file);
  }
});
$("shopSearch").addEventListener("input", renderShops);
$("shopSort").addEventListener("change", renderShops);
$("backToShops").addEventListener("click", () => {
  selectedShopKey = null;
  $("shopDetailPanel").classList.add("hidden");
  $("shopsListPanel").classList.remove("hidden");
});
$("openAdd").addEventListener("click", openDialog);
$("navAdd").addEventListener("click", openDialog);

$("closeDialog").addEventListener("click", () => dialog.close());

$("deleteVisit").addEventListener("click", deleteVisit);

$("scrollHistory").addEventListener("click", () => showView("history"));
$("showAll").addEventListener("click", () => showView("history"));

$("profileButton").addEventListener("click", () => {
  showToast("設定画面は今後追加予定です");
});

$("historyYear").addEventListener("change", renderHistory);

document.querySelectorAll(".star-picker button").forEach(b => {
  b.addEventListener("click", () => {
    setRating(Number(b.dataset.star));
  });
});

document.querySelectorAll(".nav-item[data-tab]").forEach(b => {
  b.addEventListener("click", () => showView(b.dataset.tab));
});

$("visitForm").addEventListener("submit", event => {
  event.preventDefault();

  const shopName = $("shopName").value.trim();
  const visitDate = $("visitDate").value;

  if (!shopName || !visitDate) return;

  const record = {
    shopName,
    visitDate,
    area: $("area").value.trim(),
    address: $("address").value.trim(),
    genre: $("genre").value,
    rating,
    memo: $("memo").value.trim(),
    photo: selectedPhoto
  };

  if (editingVisitId !== null) {
    const index = visits.findIndex(v => v.id === editingVisitId);

    if (index !== -1) {
      visits[index] = {
        ...visits[index],
        ...record
      };
    }
  } else {
    visits.push({
      id: Date.now(),
      ...record
    });
  }

  saveVisits();
  render();
  dialog.close();

  showToast(
    editingVisitId !== null
      ? "訪問記録を更新しました"
      : "訪問記録を保存しました"
  );

  editingVisitId = null;
});

$("todayLabel").textContent =
  new Intl.DateTimeFormat("ja-JP", {
    dateStyle: "long"
  }).format(new Date()).toUpperCase();

render();

// Service Workerを登録
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js")
      .then(() => {
        console.log("Service Worker 登録成功");
      })
      .catch(error => {
        console.error("Service Worker 登録失敗:", error);
      });
  });
}
