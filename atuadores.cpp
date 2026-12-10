#include "atuadores.h"
#include "config.h"
#include <WiFi.h>

void setLuz(bool ligar) {
  estadoLuz = ligar;
  Serial.print("Luz alterada para: ");
  Serial.println(ligar ? "LIGADA" : "DESLIGADA");
  digitalWrite(PIN_RELE_LUZ, estadoLuz ? HIGH : LOW);
}

void setTranca(bool destrancar) {
  estadoTranca = destrancar;
  Serial.print("Tranca alterada para: ");
  Serial.println(destrancar ? "DESTRANCADA" : "TRANCADA");
  digitalWrite(PIN_TRANCA, estadoTranca ? HIGH : LOW);
}

void gerenciarConexaoWiFi() {
  if (WiFi.status() != WL_CONNECTED) {
    unsigned long agora = millis();
    if (agora - ultimaTentativaConexao >= INTERVALO_RECONEXAO) {
      ultimaTentativaConexao = agora;
      Serial.println("[Wi-Fi] Ligação perdida. A tentar religar...");
      WiFi.disconnect();
      WiFi.reconnect();
    }
  }
}