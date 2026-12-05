const sensorService = require("../services/sensors.services");

exports.getAllSensorData = async (req, res) => {
  try {
    const sensor_data = await sensorService.getAllSensorData();
    res.status(200).json(sensor_data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getSensorDataById = async (req, res) => {
  try {
    const sensor_data = await sensorService.getSensorDataById(req.params.id);
    res.status(200).json(sensor_data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getSensorDataWithinRange = async (req, res) => {
  try {
    const sensor_data = await sensorService.getSensorDataWithinRange(req.body);
    res.status(200).json(sensor_data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.createSensorData = async (req, res) => {
  try {
    const sensor_data = await sensorService.createSensorData(req.body);
    res.status(200).json(sensor_data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteSensorData = async (req, res) => {
  try {
    const sensor_data = await sensorService.deleteSensorData(req.params.id);
    res.status(200).json(sensor_data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
