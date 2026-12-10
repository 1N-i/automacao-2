#include <WiFi.h>
#include <ESPmDNS.h>
#include "config.h"
#include "atuadores.h"
#include "ir_ar.h"
#include "web_api.h"

const char* SSID_REDE = "NOME_DA_REDE";
const char* SENHA_REDE = "SENHA_DA_REDE";
const char* HOST_MDNS = "NOME_FIXO_DO_IP";

IRrecv irrecv(PIN_RECEPTOR_1838, kTamanhoBufferIR, kTimeoutIR, true);
decode_results resultadosIR;

IRac ar1(PIN_EMISSOR_IR1);
IRac ar2(PIN_EMISSOR_IR2);

WebServer server(80);

bool estadoLuz = false;
bool estadoTranca = false;
String ultimoCodigoIR = "Nenhum";
unsigned long ultimaTentativaConexao = 0;

void setup() {
  Serial.begin(115200);
  pinMode(PIN_RELE_LUZ, OUTPUT);
  pinMode(PIN_TRANCA, OUTPUT);
  pinMode(PIN_PIR, INPUT);

  irrecv.enableIRIn();
  setLuz(false);
  setTranca(false);
  carregarProtocolosAr();

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(SSID_REDE, SENHA_REDE);

  Serial.print("Conectando na rede");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();
  Serial.print("IP ESP32: ");
  Serial.println(WiFi.localIP());

  if (MDNS.begin(HOST_MDNS)) {
    MDNS.addService("http", "tcp", 80);
    Serial.println("mDNS ativo: NOME_FIXO_DO_IP");
  }

  iniciarServidorWeb();
}

void loop() {
  gerenciarConexaoWiFi();
  server.handleClient();
  verificarReceptorIR();
}