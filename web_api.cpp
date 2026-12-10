#include "web_api.h"
#include "config.h"
#include "atuadores.h"
#include "ir_ar.h"
#include <ArduinoJson.h>

static void aplicarCORS() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  server.sendHeader("Access-Control-Allow-Headers", "Content-Type");
}

static void handleOptions() {
  aplicarCORS();
  server.send(204);
}

static void handleStatus() {
  aplicarCORS();
  JsonDocument doc;
  doc["luz"] = estadoLuz;
  doc["tranca"] = estadoTranca ? "destrancado" : "trancado";
  doc["presenca"] = (digitalRead(PIN_PIR) == HIGH);
  doc["ultimo_ir"] = ultimoCodigoIR;

  doc["ar1"]["ok"] = arConfigurado(ar1);
  doc["ar1"]["ligado"] = ar1.next.power;
  doc["ar1"]["temp"] = ar1.next.degrees;
  doc["ar1"]["modo"] = modoParaTexto(ar1.next.mode);

  doc["ar2"]["ok"] = arConfigurado(ar2);
  doc["ar2"]["ligado"] = ar2.next.power;
  doc["ar2"]["temp"] = ar2.next.degrees;
  doc["ar2"]["modo"] = modoParaTexto(ar2.next.mode);

  String out;
  serializeJson(doc, out);
  server.send(200, "application/json", out);
}

static void handleLuz() {
  aplicarCORS();
  if (!server.hasArg("plain")) {
    server.send(400, "application/json", "{\"erro\":\"bad req\"}");
    return;
  }
  JsonDocument doc;
  if (deserializeJson(doc, server.arg("plain"))) {
    server.send(400, "application/json", "{\"erro\":\"json\"}");
    return;
  }
  setLuz(doc["ligar"] | false);
  server.send(200, "application/json", "{\"status\":\"ok\"}");
}

static void handleTranca() {
  aplicarCORS();
  if (!server.hasArg("plain")) {
    server.send(400, "application/json", "{\"erro\":\"bad req\"}");
    return;
  }
  JsonDocument doc;
  if (deserializeJson(doc, server.arg("plain"))) {
    server.send(400, "application/json", "{\"erro\":\"json\"}");
    return;
  }
  setTranca(doc["destrancar"] | false);
  server.send(200, "application/json", "{\"status\":\"ok\"}");
}

static void handleAr() {
  aplicarCORS();
  if (!server.hasArg("plain")) {
    server.send(400, "application/json", "{\"erro\":\"bad req\"}");
    return;
  }
  JsonDocument doc;
  if (deserializeJson(doc, server.arg("plain"))) {
    server.send(400, "application/json", "{\"erro\":\"json\"}");
    return;
  }

  int idAr = doc["id"] | 1;
  IRac &arAlvo = (idAr == 2) ? ar2 : ar1;
  if (!arConfigurado(arAlvo)) {
    server.send(409, "application/json", "{\"erro\":\"nao configurado\"}");
    return;
  }

  if (doc["ligar"].is<bool>()) arAlvo.next.power = doc["ligar"].as<bool>();
  if (doc["temperatura"].is<float>()) arAlvo.next.degrees = constrain(doc["temperatura"].as<float>(), 16.0f, 30.0f);
  if (doc["modo"].is<const char*>()) arAlvo.next.mode = textoParaModo(doc["modo"].as<String>());
  arAlvo.next.celsius = true;

  if (enviarAr(arAlvo)) {
    server.send(200, "application/json", "{\"status\":\"ok\"}");
  } else {
    server.send(500, "application/json", "{\"erro\":\"ir\"}");
  }
}

void iniciarServidorWeb() {
  server.on("/status", HTTP_GET, handleStatus);
  server.on("/luz", HTTP_POST, handleLuz);
  server.on("/tranca", HTTP_POST, handleTranca);
  server.on("/ar", HTTP_POST, handleAr);
  server.on("/luz", HTTP_OPTIONS, handleOptions);
  server.on("/tranca", HTTP_OPTIONS, handleOptions);
  server.on("/ar", HTTP_OPTIONS, handleOptions);
  server.begin();
}