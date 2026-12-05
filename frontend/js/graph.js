const API_URL = "http://localhost:3000";
const MAX_DATA_POINTS = 20;

const times = [];
const temperature = [];
const pressure = [];
const airQuality = [];
const lightIntensity = [];

let socket = null;
let chartsReady = false;

// Cấu hình chung cho biểu đồ đường
function createChartLayout(title, yTitle) {
  return {
    title,
    autosize: true,
    margin: { t: 55, r: 20, b: 55, l: 60 },
    xaxis: {
      title: "Time",
      type: "date",
    },
    yaxis: {
      title: yTitle,
      automargin: true,
    },
  };
}

// Khởi tạo 5 biểu đồ
async function createCharts() {
  const config = { responsive: true };

  await Promise.all([
    Plotly.newPlot(
      "tempGraph",
      [
        {
          x: times,
          y: temperature,
          type: "scatter",
          mode: "lines+markers",
          name: "Temperature",
          line: { color: "red" },
        },
      ],
      createChartLayout("Temperature (°C)", "°C"),
      config,
    ),

    Plotly.newPlot(
      "pressureGraph",
      [
        {
          x: times,
          y: pressure,
          type: "scatter",
          mode: "lines+markers",
          name: "Pressure",
          line: { color: "blue" },
        },
      ],
      createChartLayout("Pressure (hPa)", "hPa"),
      config,
    ),

    Plotly.newPlot(
      "airQualityGraph",
      [
        {
          x: times,
          y: airQuality,
          type: "scatter",
          mode: "lines+markers",
          name: "Air Quality",
          line: { color: "green" },
        },
      ],
      createChartLayout("Air Quality", "Value"),
      config,
    ),

    Plotly.newPlot(
      "lightGraph",
      [
        {
          x: times,
          y: lightIntensity,
          type: "scatter",
          mode: "lines+markers",
          name: "Light Intensity",
          line: { color: "orange" },
        },
      ],
      createChartLayout("Light Intensity", "Value"),
      config,
    ),

    Plotly.newPlot(
      "gaugeGraph",
      [
        {
          type: "indicator",
          mode: "gauge+number",
          value: 0,
          gauge: {
            axis: { range: [0, 100] },
            steps: [
              { range: [0, 20], color: "lightblue" },
              { range: [20, 30], color: "lightgreen" },
              { range: [30, 50], color: "orange" },
              { range: [50, 100], color: "lightcoral" },
            ],
          },
        },
      ],
      {
        title: "Temperature Gauge",
        margin: { t: 50, r: 30, b: 20, l: 30 },
      },
      config,
    ),
  ]);

  chartsReady = true;
}

// Chuẩn hóa tên trường từ dữ liệu backend/database
function normalizeData(raw) {
  return {
    temperature: Number(raw.temperature),
    pressure: Number(raw.pressure),
    airQuality: Number(raw.airQuality ?? raw.air_quality),
    lightIntensity: Number(raw.lightIntensity ?? raw.light_intensity),
  };
}

// Cập nhật số liệu trên dashboard
function updateSensorValues(data) {
  document.getElementById("temp_raw").textContent = data.temperature.toFixed(2);

  document.getElementById("pres_raw").textContent = data.pressure.toFixed(2);

  document.getElementById("air_raw").textContent = data.airQuality.toFixed(2);

  document.getElementById("light_raw").textContent =
    data.lightIntensity.toFixed(2);
}

// Thêm dữ liệu và cập nhật biểu đồ
function updateDashboard(rawData, timestamp = new Date()) {
  if (!chartsReady) {
    console.warn("Biểu đồ chưa khởi tạo xong.");
    return;
  }

  const data = normalizeData(rawData);

  if (!Object.values(data).every(Number.isFinite)) {
    console.error("Dữ liệu cảm biến không hợp lệ:", rawData);
    return;
  }

  const time = new Date(timestamp);

  if (Number.isNaN(time.getTime())) {
    console.error("Timestamp không hợp lệ:", timestamp);
    return;
  }

  times.push(time);
  temperature.push(data.temperature);
  pressure.push(data.pressure);
  airQuality.push(data.airQuality);
  lightIntensity.push(data.lightIntensity);

  // Giữ tối đa 20 điểm dữ liệu trên biểu đồ
  while (times.length > MAX_DATA_POINTS) {
    times.shift();
    temperature.shift();
    pressure.shift();
    airQuality.shift();
    lightIntensity.shift();
  }

  updateSensorValues(data);

  Plotly.update("tempGraph", {
    x: [times],
    y: [temperature],
  });

  Plotly.update("pressureGraph", {
    x: [times],
    y: [pressure],
  });

  Plotly.update("airQualityGraph", {
    x: [times],
    y: [airQuality],
  });

  Plotly.update("lightGraph", {
    x: [times],
    y: [lightIntensity],
  });

  Plotly.restyle(
    "gaugeGraph",
    {
      value: [data.temperature],
    },
    [0],
  );

  console.log("Dashboard đã cập nhật:", data);
}

// Tải dữ liệu lịch sử từ PostgreSQL thông qua API
async function loadHistoricalData() {
  try {
    const response = await fetch(`${API_URL}/api/sensor-data`);

    if (!response.ok) {
      throw new Error(`API trả về HTTP ${response.status}`);
    }

    const rows = await response.json();

    if (!Array.isArray(rows)) {
      throw new Error("API không trả về mảng dữ liệu.");
    }

    // API hiện trả về bản ghi mới nhất trước.
    // Lấy tối đa 20 bản ghi và đảo thứ tự để vẽ từ cũ đến mới.
    rows
      .slice(0, MAX_DATA_POINTS)
      .reverse()
      .forEach((row) => {
        updateDashboard(row, row.timestamp);
      });

    console.log(
      `Đã tải ${Math.min(rows.length, MAX_DATA_POINTS)} bản ghi lịch sử.`,
    );
  } catch (error) {
    console.error("Không tải được dữ liệu lịch sử:", error);
  }
}

// Kết nối backend và nhận dữ liệu mới từ MQTT
function connectSocket() {
  socket = io(API_URL);

  socket.on("connect", () => {
    console.log("Socket.IO đã kết nối:", socket.id);

    const status = document.getElementById("connectionStatus");
    status.textContent = "Backend connected";
    status.className = "status connected";
  });

  socket.on("disconnect", (reason) => {
    console.warn("Socket.IO mất kết nối:", reason);

    const status = document.getElementById("connectionStatus");
    status.textContent = "Backend disconnected";
    status.className = "status disconnected";
  });

  socket.on("connect_error", (error) => {
    console.error("Lỗi Socket.IO:", error.message);

    const status = document.getElementById("connectionStatus");
    status.textContent = "Connection error";
    status.className = "status disconnected";
  });

  socket.on("sensorData", (data) => {
    console.log("Nhận dữ liệu MQTT mới:", data);
    updateDashboard(data);
  });
}

// Xử lý công tắc điều khiển
function setupSensorControls() {
  document.querySelectorAll(".sensor-checkbox").forEach((checkbox) => {
    checkbox.addEventListener("change", (event) => {
      const sensorName = event.target.dataset.sensor;
      const state = event.target.checked ? 1 : 0;

      if (!socket || !socket.connected) {
        console.warn("Backend chưa kết nối, không gửi được lệnh.");

        event.target.checked = !event.target.checked;
        return;
      }

      socket.emit("checkBoxData", `${sensorName},${state}`);

      console.log("Đã gửi lệnh điều khiển:", sensorName, state);
    });
  });
}

// Khởi động ứng dụng
async function initDashboard() {
  try {
    await createCharts();
    await loadHistoricalData();

    connectSocket();
    setupSensorControls();
  } catch (error) {
    console.error("Không thể khởi tạo dashboard:", error);
  }
}

document.addEventListener("DOMContentLoaded", initDashboard);
