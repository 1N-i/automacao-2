#include "ir_ar.h"
#include <Preferences.h>

static Preferences prefs;

const char* modoParaTexto(stdAc::opmode_t modo) {
  switch (modo) {
    case stdAc::opmode_t::kHeat: return "quente";
    case stdAc::opmode_t::kAuto: return "auto";
    case stdAc::opmode_t::kFan:  return "ventilar";
    case stdAc::opmode_t::kDry:  return "seco";
    default:                     return "frio";
  }
}

stdAc::opmode_t textoParaModo(const String& texto) {
  if (texto == "quente")   return stdAc::opmode_t::kHeat;
  if (texto == "auto")     return stdAc::opmode_t::kAuto;
  if (texto == "ventilar") return stdAc::opmode_t::kFan;
  if (texto == "seco")     return stdAc::opmode_t::kDry;
  return stdAc::opmode_t::kCool;
}

bool arConfigurado(IRac &arInst) {
  return arInst.next.protocol != decode_type_t::UNKNOWN;
}

void carregarProtocolosAr() {
  prefs.begin("ar", true);
  ar1.next.protocol = (decode_type_t)prefs.getInt("prot1", (int)decode_type_t::UNKNOWN);
  ar1.next.model = prefs.getShort("mod1", -1);
  ar2.next.protocol = (decode_type_t)prefs.getInt("prot2", (int)decode_type_t::UNKNOWN);
  ar2.next.model = prefs.getShort("mod2", -1);
  prefs.end();

  ar1.next.power = false; ar1.next.mode = stdAc::opmode_t::kCool; ar1.next.degrees = 23; ar1.next.celsius = true;
  ar2.next.power = false; ar2.next.mode = stdAc::opmode_t::kCool; ar2.next.degrees = 23; ar2.next.celsius = true;
}

void salvarProtocoloAr(int id, decode_type_t prot, int16_t mod) {
  prefs.begin("ar", false);
  if (id == 1) {
    prefs.putInt("prot1", (int)prot);
    prefs.putShort("mod1", mod);
  } else {
    prefs.putInt("prot2", (int)prot);
    prefs.putShort("mod2", mod);
  }
  prefs.end();
  Serial.printf("[MEMÓRIA] Protocolo do Ar %d guardado com sucesso!\n", id);
}

bool enviarAr(IRac &arInst) {
  if (!arConfigurado(arInst)) return false;
  irrecv.disableIRIn();
  bool ok = arInst.sendAc();
  irrecv.enableIRIn();
  return ok;
}

void verificarReceptorIR() {
  if (!irrecv.decode(&resultadosIR)) return;

  ultimoCodigoIR = resultToHexidecimal(&resultadosIR);
  decode_type_t protocolo = resultadosIR.decode_type;

  Serial.println("");
  Serial.print("Sinal IR Recebido: ");
  Serial.println(ultimoCodigoIR);
  Serial.print("Protocolo Detetado: ");
  Serial.println(typeToString(protocolo));

  if (IRac::isProtocolSupported(protocolo)) {
    stdAc::state_t lido;
    if (IRAcUtils::decodeToState(&resultadosIR, &lido, &ar1.next)) {
      bool protNovo = (lido.protocol != ar1.next.protocol) || (lido.model != ar1.next.model);
      ar1.next = lido;
      ar1.markAsSent();
      if (protNovo) salvarProtocoloAr(1, lido.protocol, lido.model);
      Serial.println("[AR 1] Estado atualizado pelo comando físico.");
    }

    if (IRAcUtils::decodeToState(&resultadosIR, &lido, &ar2.next)) {
      bool protNovo = (lido.protocol != ar2.next.protocol) || (lido.model != ar2.next.model);
      ar2.next = lido;
      ar2.markAsSent();
      if (protNovo) salvarProtocoloAr(2, lido.protocol, lido.model);
      Serial.println("[AR 2] Estado atualizado pelo comando físico.");
    }
    Serial.println(IRAcUtils::resultAcToString(&resultadosIR));
  }
  Serial.println("");

  irrecv.resume();
}