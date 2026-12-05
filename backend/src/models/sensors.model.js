const pool = require("./db");

// 1. Tự động tạo bảng nếu chưa tồn tại
const createSensorDataTable = async () => {
  const query = `
    CREATE TABLE IF NOT EXISTS sensor_data (
      id SERIAL PRIMARY KEY,
      timestamp TIMESTAMPTZ DEFAULT NOW(),
      temperature NUMERIC,
      pressure NUMERIC,
      air_quality NUMERIC,
      light_intensity NUMERIC
    );
  `;

  try {
    await pool.query(query);
    console.log(">>> Check/Create table 'sensor_data' successfully!");
  } catch (err) {
    console.error("Error creating table sensor_data:", err.message);
  }
};

// Tạo bảng khi khởi động model
createSensorDataTable();

// 2. Lấy toàn bộ dữ liệu
const getAllSensorData = async () => {
  try {
    const result = await pool.query(
      "SELECT * FROM sensor_data ORDER BY timestamp DESC",
    );

    return result.rows;
  } catch (err) {
    throw new Error(err.message);
  }
};

// 3. Lấy dữ liệu theo ID
const getSensorDataById = async (id) => {
  try {
    const result = await pool.query("SELECT * FROM sensor_data WHERE id = $1", [
      id,
    ]);

    return result.rows[0];
  } catch (err) {
    throw new Error(err.message);
  }
};

// 4. Lấy và thống kê dữ liệu theo khoảng thời gian
const getSensorDataWithinRange = async (time) => {
  try {
    const { timeStart, timeEnd, unit } = time;

    const allowedUnits = ["minute", "hour", "day", "year"];

    if (!allowedUnits.includes(unit)) {
      throw new Error("Đơn vị thời gian không hợp lệ");
    }

    const query = `
      SELECT
        date_trunc($1, timestamp) AS timestamp,
        ROUND(AVG(temperature), 2) AS temperature,
        ROUND(AVG(pressure), 2) AS pressure,
        ROUND(AVG(air_quality), 2) AS air_quality,
        ROUND(AVG(light_intensity), 2) AS light_intensity,
        COUNT(*) AS sample_count
      FROM sensor_data
      WHERE timestamp >= $2::date
        AND timestamp < ($3::date + INTERVAL '1 day')
      GROUP BY date_trunc($1, timestamp)
      ORDER BY date_trunc($1, timestamp) ASC;
    `;

    const values = [unit, timeStart, timeEnd];
    const result = await pool.query(query, values);

    return result.rows;
  } catch (err) {
    throw err;
  }
};

// 5. Thêm dữ liệu cảm biến mới
const createSensorData = async (data) => {
  try {
    const query = `
      INSERT INTO sensor_data (
        temperature,
        pressure,
        air_quality,
        light_intensity
      )
      VALUES ($1, $2, $3, $4)
      RETURNING *;
    `;

    // Tên thuộc tính khớp với index.js
    const values = [
      data.temperature,
      data.pressure,
      data.airQuality,
      data.lightIntensity,
    ];

    const result = await pool.query(query, values);

    return result.rows[0];
  } catch (err) {
    throw new Error(err.message);
  }
};

// 6. Xóa dữ liệu theo ID
const deleteSensorData = async (id) => {
  try {
    const query = `
      DELETE FROM sensor_data
      WHERE id = $1
      RETURNING *;
    `;

    const result = await pool.query(query, [id]);

    return result.rows[0];
  } catch (err) {
    throw new Error(err.message);
  }
};

// 7. Export các hàm
module.exports = {
  getAllSensorData,
  getSensorDataWithinRange,
  getSensorDataById,
  createSensorData,
  deleteSensorData,
};
