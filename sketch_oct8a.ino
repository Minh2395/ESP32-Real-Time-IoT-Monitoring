#include <WiFi.h>
#include <PubSubClient.h>
#include <HTTPClient.h>
#include <ESP32Servo.h>


// Setup credentials for wifi and MQTT
const char * ssid = "TiNa";
const char * pswrd = "Vongominh*23";
const char * mqtt_server = "192.168.1.254";

// Define pins for the sensors
const int tempPin = 32;
const int presPin = 33;
const int airPin = 12;
const int lightPin = 14;

Servo myServo; // Create a servo object
int servoPin = 13;

// Setup wifi and MQTT Client
WiFiClient espClient;
PubSubClient client(espClient);

void setup_wifi() {
  delay(10);
  Serial.print("Đang kết nối tới ...");
  Serial.println(ssid);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.print("");
  Serial.println("Wifi đã kết nối!");
}

void reconnect() {
  // Loop until we are connected
  while (!client.connected()) {
    // Attempt to connect
    if (client.connect("ESP32Client")) {
      Serial.println("Đã kết nối!");

      // Subscribe to a topic from the broker
      client.subscribe("esp/cmd");
    } else {
      Serial.print("Kết nối lại thất bại = ");
      Serial.print(client.state());
      Serial.print("Thử lại sau 5 giây");
      delay(5000);
    }
  }
}

void callback(char * topic, byte * payload, unsigned int length) {
  String message;
  for (int i = 0; i < length; i++) {
    message += (char)payload[i];
  }
  Serial.println(message);

  // Handle the message
  if(String(topic) == "esp/cmd") {
    Serial.println("Tin nhắn nhận được: " + message);
    // Parse string
    parseStr(message);
  }
}

void parseStr(const String & str) {
  // Find the commaIndex
  int commaIndex = str.indexOf(",");

  // Extract the sensorName and sensor state
  String sensorName = str.substring(0, commaIndex);
  int pinState = str.substring(commaIndex + 1).toInt();
  Serial.println("Tên bộ cảm biến: " + sensorName + ", trạng thái chân cắm: " + pinState);

  // Execute the command
  if (sensorName == "temperature") {
    digitalWrite(tempPin, pinState);
  } else if (sensorName == "pressure") {
    digitalWrite(presPin, pinState);
  } else if (sensorName == "air") {
    //digitalWrite(airPin, pinState);
    run_servo(pinState);
  } else if (sensorName == "light") {
    digitalWrite(lightPin, pinState);
  } else {
    // Handle unknown sensor names
  }
}

void setup() {
  // put your setup code here, to run once:
  Serial.begin(115200);
  setup_wifi();
  client.setServer(mqtt_server, 1883);
  client.setCallback(callback);

  myServo.attach(servoPin); // Attach servo

  // Setup the pin modes
  pinMode(tempPin, OUTPUT);
  pinMode(presPin, OUTPUT);
  pinMode(airPin, OUTPUT);
  pinMode(lightPin, OUTPUT);

}

void loop() {
  // put your main code here, to run repeatedly:
  if (!client.connected()) {
    reconnect();
  }
  client.loop();

  // simulate sensor
  float temperature = random(0, 100) + random(0, 100) / 100.0;
  float pressure = random(0, 1000) + random(0, 100) / 100.0;
  float airQuality = random(0, 500) + random(0, 100) / 100.0;
  float light = random(0, 100) + random(0, 100) / 100.0;

  // Combine values into a string
  String payload = String(temperature) + "," + String(pressure) + "," + String(airQuality) + "," + String(light);

  // Publish payload
  client.publish("home/sensors/data", payload.c_str());
  Serial.print("Sensor data sent: ");
  Serial.print(payload);
  
  delay(5000);
}

void run_servo(int value) {
  if (value == 0) {
    myServo.write(0);
  } else {
    myServo.write(180);
  }
}