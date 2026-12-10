#ifndef IR_AR_H
#define IR_AR_H

#include "config.h"

const char* modoParaTexto(stdAc::opmode_t modo);
stdAc::opmode_t textoParaModo(const String& texto);
bool arConfigurado(IRac &arInst);
void carregarProtocolosAr();
void salvarProtocoloAr(int id, decode_type_t prot, int16_t mod);
bool enviarAr(IRac &arInst);
void verificarReceptorIR();

#endif