const express = require("express");
const mqtt = require("mqtt");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const app = express();
const port = 3000;

const server = http.createServer(app);

// Cấu hình CORS cho Frontend chạy bằng VS Code Live Server
const allowedOrigins = ["http://localhost:5500", "http://127.0.0.1:5500"];

app.use(
  cors({
    origin: allowedOrigins,
  }),
);

app.use(express.json());

// Khởi tạo Socket.IO
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
  },
});

// Import routes và model
const routes = require("./src/routes/index");
const sensorModel = require("./src/models/sensors.model");

// Đăng ký API có sẵn
app.use("/api", routes);

// Bộ đệm dữ liệu cảm biến
let sensorBuffer = [];

// ========================================
// API
// ========================================

// Kiểm tra Backend
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "IoT Sensor Backend is running",
    port,
  });
});

// Lấy dữ liệu cảm biến ban đầu cho Frontend
app.get("/api/sensor-data", async (req, res) => {
  try {
    const data = await sensorModel.getAllSensorData();
    res.json(data);
  } catch (err) {
    console.error("Failed to retrieve sensor data:", err.message);

    res.status(500).json({
      success: false,
      message: "Error retrieving sensor data",
    });
  }
});

// ========================================
// MQTT
// ========================================

const mqttClient = mqtt.connect("mqtt://broker.hivemq.com:1883");

mqttClient.on("connect", () => {
  console.log("Backend connected to HiveMQ broker");

  mqttClient.subscribe("home/sensors/data", (err) => {
    if (err) {
      console.error("MQTT subscribe error:", err.message);
    } else {
      console.log("Subscribed to home/sensors/data");
    }
  });
});

mqttClient.on("reconnect", () => {
  console.log("Reconnecting to MQTT broker...");
});

mqttClient.on("error", (err) => {
  console.error("MQTT error:", err.message);
});

// Nhận dữ liệu cảm biến từ ESP32
mqttClient.on("message", async (topic, message) => {
  if (topic !== "home/sensors/data") {
    return;
  }

  const payload = message.toString();
  console.log("MQTT payload:", payload);

  const sensorData = convert_payload_str_to_obj(payload);

  if (Object.values(sensorData).some((value) => !Number.isFinite(value))) {
    console.error("Invalid sensor payload:", payload);
    return;
  }

  console.log("Sensor data:", sensorData);

  // Gửi dữ liệu realtime đến tất cả Frontend đang kết nối
  io.emit("sensorData", sensorData);

  // Gom 60 mẫu rồi lưu trung bình vào database
  try {
    await save_avg_sensor_data(sensorData);
  } catch (err) {
    console.error("Failed to save sensor data:", err.message);
  }
});

// ========================================
// SOCKET.IO
// ========================================

io.on("connection", (socket) => {
  console.log("Frontend connected:", socket.id);

  // Nhận lệnh điều khiển từ Frontend
  socket.on("checkBoxData", (checkBoxData) => {
    mqttClient.publish("esp/cmd", String(checkBoxData), (err) => {
      if (err) {
        console.error("Failed to publish command:", err.message);
      } else {
        console.log("MQTT command sent:", checkBoxData);
      }
    });
  });

  // Tìm kiếm và thống kê dữ liệu theo khoảng thời gian
  socket.on("searchTimeRange", async (searchTime) => {
    try {
      const { timeStart, timeEnd, unit } = searchTime;

      const allowedUnits = ["minute", "hour", "day", "year"];

      if (!timeStart || !timeEnd || !allowedUnits.includes(unit)) {
        socket.emit("recRange", []);
        return;
      }

      const data = await sensorModel.getSensorDataWithinRange({
        timeStart,
        timeEnd,
        unit,
      });

      socket.emit("recRange", data);
    } catch (err) {
      console.error("Failed to query sensor data:", err.message);
      socket.emit("recRange", []);
    }
  });

  socket.on("disconnect", () => {
    console.log("Frontend disconnected:", socket.id);
  });
});

// ========================================
// XỬ LÝ DỮ LIỆU CẢM BIẾN
// ========================================

function convert_payload_str_to_obj(payloadStr) {
  const values = payloadStr.split(",").map((value) => Number(value.trim()));

  return {
    temperature: values[0],
    pressure: values[1],
    airQuality: values[2],
    lightIntensity: values[3],
  };
}

// Lưu trung bình mỗi 60 mẫu
async function save_avg_sensor_data(data) {
  sensorBuffer.push(data);

  if (sensorBuffer.length < 60) {
    return;
  }

  const samples = sensorBuffer.splice(0, 60);

  const average = (key) =>
    samples.reduce((sum, item) => sum + item[key], 0) / samples.length;

  const saveObj = {
    temperature: average("temperature").toFixed(2),
    pressure: average("pressure").toFixed(2),
    airQuality: average("airQuality").toFixed(2),
    lightIntensity: average("lightIntensity").toFixed(2),
  };

  try {
    const result = await sensorModel.createSensorData(saveObj);
    console.log("Saved average sensor data:", result);
  } catch (err) {
    // Giữ lại mẫu để có thể thử lưu lại ở lần tiếp theo
    sensorBuffer.unshift(...samples);
    throw err;
  }
}

// ========================================
// KHỞI ĐỘNG SERVER
// ========================================

server.listen(port, () => {
  console.log(`Backend running: http://localhost:${port}`);
  console.log(`Sensor API: http://localhost:${port}/api/sensor-data`);
});
