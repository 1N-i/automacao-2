#ifndef CONFIG_H
#define CONFIG_H

#include <Arduino.h>
#include <IRremoteESP8266.h>
#include <IRrecv.h>
#include <IRsend.h>
#include <IRac.h>
#include <IRutils.h>
#include <WebServer.h>

// Definição dos pinos de hardware
const int PIN_RELE_LUZ = 5;       // Relé da luz
const int PIN_TRANCA = 19;        // Tranca elétrica / Relé 2
const int PIN_PIR = 23;           // Sensor de presença PIR
const int PIN_RECEPTOR_1838 = 16; // Sinal 'S' do recetor IR (VS1838B)

// Dois pinos emissores dedicados
const int PIN_EMISSOR_IR1 = 4;    // LED infravermelho Ar 01
const int PIN_EMISSOR_IR2 = 17;   // LED infravermelho Ar 02

// Configuração do recetor IR e reconexão Wi-Fi
const uint16_t kTamanhoBufferIR = 1024;
const uint8_t kTimeoutIR = 50;
const unsigned long INTERVALO_RECONEXAO = 10000;

// Instâncias e variáveis globais partilhadas
extern IRrecv irrecv;
extern decode_results resultadosIR;
extern IRac ar1;
extern IRac ar2;
extern WebServer server;

extern bool estadoLuz;
extern bool estadoTranca;
extern String ultimoCodigoIR;
extern unsigned long ultimaTentativaConexao;

#endif