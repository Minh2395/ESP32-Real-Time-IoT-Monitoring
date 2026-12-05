const API_URL = "http://localhost:3000";
const REFRESH_INTERVAL = 2000;
const MAX_ROWS = 200;

let socket = null;
let currentView = "all";
let latestRecords = [];
let isLoading = false;
let refreshTimer = null;

const tableBody = document.getElementById("tableBody");
const resultStatus = document.getElementById("resultStatus");
const connectionStatus = document.getElementById("connectionStatus");
const searchInput = document.getElementById("search");

function formatTimestamp(value) {
  if (!value) return "--";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString("vi-VN");
}

function normalizeRecord(item) {
  return {
    id: item.id ?? null,
    timestamp: item.timestamp ?? null,
    temperature: item.temperature ?? "--",
    pressure: item.pressure ?? "--",
    airQuality: item.air_quality ?? item.airQuality ?? "--",
    lightIntensity: item.light_intensity ?? item.lightIntensity ?? "--",
  };
}

function createCell(value) {
  const cell = document.createElement("td");
  cell.textContent = value ?? "--";
  return cell;
}

function createRecordRow(rawRecord) {
  const record = normalizeRecord(rawRecord);
  const row = document.createElement("tr");

  row.appendChild(createCell(formatTimestamp(record.timestamp)));
  row.appendChild(createCell(record.temperature));
  row.appendChild(createCell(record.pressure));
  row.appendChild(createCell(record.airQuality));
  row.appendChild(createCell(record.lightIntensity));

  return row;
}

function showEmptyMessage(message) {
  tableBody.replaceChildren();

  const row = document.createElement("tr");
  const cell = createCell(message);

  cell.colSpan = 5;
  cell.className = "w3-center";

  row.appendChild(cell);
  tableBody.appendChild(row);
}

function renderRecords(records) {
  tableBody.replaceChildren();

  if (!Array.isArray(records) || records.length === 0) {
    showEmptyMessage("No sensor data found");
    resultStatus.textContent = "No records found";
    return;
  }

  const fragment = document.createDocumentFragment();

  records.forEach((record) => {
    fragment.appendChild(createRecordRow(record));
  });

  tableBody.appendChild(fragment);
  resultStatus.textContent = `Showing ${records.length} database record(s)`;
}

// Chỉ lấy dữ liệu đã được backend lưu trong database.
async function loadSensorData({ silent = false } = {}) {
  if (isLoading) return;

  isLoading = true;

  try {
    const response = await fetch(`${API_URL}/api/sensor-data`, {
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
      throw new Error("API did not return an array");
    }

    // API trả bản ghi mới nhất trước.
    latestRecords = data.slice(0, MAX_ROWS).map(normalizeRecord);

    // Không ghi đè kết quả tìm kiếm khi đang tìm kiếm.
    if (currentView === "all") {
      renderRecords(latestRecords);
    }
  } catch (error) {
    console.error("Không tải được dữ liệu database:", error);

    if (!silent && currentView === "all") {
      resultStatus.textContent = "Failed to load database records";
    }
  } finally {
    isLoading = false;
  }
}

// Kết nối Socket.IO để theo dõi trạng thái backend
// và nhận kết quả tìm kiếm theo khoảng thời gian.
function connectSocket() {
  socket = io(API_URL);

  socket.on("connect", () => {
    connectionStatus.textContent = "Connected to backend";
    connectionStatus.className = "status connected";

    console.log("Detail Socket.IO connected:", socket.id);
  });

  socket.on("disconnect", (reason) => {
    connectionStatus.textContent = "Disconnected from backend";
    connectionStatus.className = "status disconnected";

    console.warn("Socket.IO disconnected:", reason);
  });

  socket.on("connect_error", (error) => {
    connectionStatus.textContent = "Connection error";
    connectionStatus.className = "status disconnected";

    console.error("Socket.IO error:", error.message);
  });

  // Không nghe sensorData để tránh hiển thị trực tiếp
  // các mẫu MQTT chưa xác nhận trong database.

  socket.on("recRange", (data) => {
    if (!Array.isArray(data)) {
      resultStatus.textContent = "Invalid search result";
      return;
    }

    renderRecords(data.map(normalizeRecord));
    resultStatus.textContent = `Search result: ${data.length} record(s)`;
  });
}

// Tìm kiếm theo khoảng thời gian
function searchByTimeRange() {
  const input = searchInput.value.trim();
  const parts = input.split(",");

  if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) {
    alert(
      "Nhập ngày bắt đầu và ngày kết thúc theo định dạng YYYY-MM-DD, YYYY-MM-DD.",
    );
    return;
  }

  const timeStart = parts[0].trim();
  const timeEnd = parts[1].trim();

  // Kiểm tra định dạng và tính hợp lệ của ngày.
  const isValidDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }

    const date = new Date(`${value}T00:00:00Z`);

    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  };

  if (!isValidDate(timeStart) || !isValidDate(timeEnd)) {
    alert("Ngày không hợp lệ. Vui lòng nhập YYYY-MM-DD.");
    return;
  }

  if (timeStart > timeEnd) {
    alert("Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.");
    return;
  }

  const selectedUnit = document.querySelector('input[name="option"]:checked');

  if (!selectedUnit) {
    alert("Vui lòng chọn Phút, Giờ, Ngày hoặc Năm.");
    return;
  }

  if (!socket || !socket.connected) {
    alert("Backend chưa kết nối.");
    return;
  }

  currentView = "search";

  resultStatus.textContent = "Đang tổng hợp dữ liệu...";
  showEmptyMessage("Đang truy vấn database...");

  socket.emit("searchTimeRange", {
    timeStart,
    timeEnd,
    unit: selectedUnit.value,
  });
}

// Quay lại danh sách dữ liệu database
async function showAllRecords() {
  currentView = "all";
  await loadSensorData();
}

function setupEventListeners() {
  document.querySelectorAll('input[name="option"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      document.getElementById("selectedOption").textContent = radio.value;
    });
  });

  document
    .getElementById("searchButton")
    .addEventListener("click", searchByTimeRange);

  searchInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      searchByTimeRange();
    }
  });

  document
    .getElementById("showAllButton")
    .addEventListener("click", showAllRecords);
}

async function initDetailPage() {
  setupEventListeners();

  await loadSensorData();

  connectSocket();

  // Đồng bộ lại từ database mỗi 2 giây.
  refreshTimer = setInterval(() => {
    if (currentView === "all") {
      loadSensorData({ silent: true });
    }
  }, REFRESH_INTERVAL);
}

document.addEventListener("DOMContentLoaded", initDetailPage);

window.addEventListener("pagehide", () => {
  if (refreshTimer !== null) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }

  if (socket) {
    socket.disconnect();
  }
});
