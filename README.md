# SmartHome IoT

An IoT sensor monitoring application for real-time data. The backend receives data over MQTT, stores aggregated readings in PostgreSQL, and streams data to the web interface using Socket.IO.

## Components

- `sketch_oct8a.ino`: ESP32 firmware; currently generates simulated sensor readings and sends them over MQTT.
- `backend/`: Node.js/Express API, MQTT client, Socket.IO server, and PostgreSQL connection.
- `frontend/html/graph.html`: real-time dashboard and charts.
- `frontend/html/detail.html`: sensor records and date-range search.

## Requirements

- Node.js và npm
- PostgreSQL
- Arduino IDE, an ESP32 board, and the Arduino libraries `PubSubClient` and `ESP32Servo`
- A web browser and VS Code Live Server (or another static web server)

## Configure and run the backend

1. Create a PostgreSQL database named `home` (or configure a different name using environment variables).
2. In the `backend` directory, create a `.env` file with your database connection settings:

   ```dotenv
   PG_USER=postgres
   PG_HOST=localhost
   PG_DATABASE=home
   PG_PASSWORD=your_postgres_password
   PG_PORT=5432
   ```

3. Install dependencies and start the server:

   ```powershell
   cd backend
   npm install
   node index.js
   ```

   The backend runs at `http://localhost:3000`. On startup, the application creates the `sensor_data` table if it does not already exist.

## Run the frontend

Open the project root in VS Code and start Live Server on port `5500`. Then open:

- `frontend/html/graph.html` — dashboard
- `frontend/html/detail.html` — sensor history

The backend currently allows CORS requests only from `http://localhost:5500` and `http://127.0.0.1:5500`. If you use a different host or port, update `allowedOrigins` in `backend/index.js`.

## Firmware and MQTT

The backend connects to the public broker at `broker.hivemq.com:1883`, receives readings on the `home/sensors/data` topic, and sends control commands on the `esp/cmd` topic. Sensor payloads contain four comma-separated values in this order: temperature, pressure, air quality, and light intensity.

Before flashing the firmware, configure your Wi-Fi SSID and password, and set the firmware's broker to match the one used by the backend. Note: the firmware currently specifies a different broker address, and its Wi-Fi setup does not call `WiFi.begin(...)`. Both issues must be fixed for the ESP32 to connect and send data. Do not store real Wi-Fi credentials in shared or committed source code. If credentials have already been committed, rotate them.

The firmware currently generates random values to simulate sensors; it does not read physical sensors. The backend receives one sample every five seconds and stores the average of every 60 samples (approximately five minutes) in PostgreSQL. The dashboard receives MQTT samples in real time; the detail page displays records stored in the database.

## API and events

- `GET /` — backend health check.
- `GET /api/sensor-data` — retrieve stored records.
- `/api/sensor` — REST endpoints to list, create, retrieve by ID, search by date range, and delete records.
- Socket.IO `sensorData` — new sensor readings.
- Socket.IO `searchTimeRange` / `recRange` — request and return aggregated data for a date range using `minute`, `hour`, `day`, or `year` units.
- Socket.IO `checkBoxData` — forwards control commands to the MQTT `esp/cmd` topic.

## License

This project is licensed under the MIT License. See [LICENSE.md](LICENSE.md).