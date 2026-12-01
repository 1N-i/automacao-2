import { joinRoom } from 'https://esm.sh/trystero@0.27.0';

const APP_ID = 'minichat-wifi-local';
const AUTOR_SISTEMA = 'Automação IFRJ';
const TEMP_MIN = 16;
const TEMP_MAX = 30;

const mensagensProcessadas = new Set();
const paresConectados = new Set();

function atualizarBadgeBridge(texto, estado, detalhe = '') {
    const badge = document.getElementById('chatBridgeStatus');
    const label = document.getElementById('chatBridgeText');
    if (!badge || !label) return;

    badge.className = `system-status bridge-${estado}`;
    label.innerText = texto;
    if (detalhe) badge.title = detalhe;
}

async function criarCanalAcao(room, nome) {
    const acao = await room.makeAction(nome);
    if (Array.isArray(acao)) {
        return { send: acao[0], get: acao[1] };
    }
    if (acao && typeof acao === 'object') {
        if (typeof acao.send === 'function' && typeof acao.get === 'function') {
            return { send: acao.send, get: acao.get };
        }
        const funcoes = Object.values(acao).filter((v) => typeof v === 'function');
        if (funcoes.length >= 2) {
            return { send: funcoes[0], get: funcoes[1] };
        }
    }
    throw new Error(`Retorno inesperado em makeAction("${nome}")`);
}

async function descobrirSalaPorIP() {
    const provedores = [
        { url: 'https://api.ipify.org?format=json', campo: 'ip' },
        { url: 'https://api4.my-ip.io/v2/ip.json', campo: 'ip' }
    ];

    for (const prov of provedores) {
        try {
            const res = await fetch(prov.url, { signal: AbortSignal.timeout(4000) });
            if (!res.ok) continue;
            const dados = await res.json();
            const ip = dados?.[prov.campo];
            if (ip) return ip.replace(/\./g, '-');
        } catch (_) {
            // Tenta o próximo provedor
        }
    }

    return 'ifrj-rede-local';
}

function normalizarTexto(str) {
    return str
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();
}

function extrairConteudoMensagem(dados) {
    if (typeof dados === 'string') {
        return { texto: dados, autor: '', id: null };
    }
    if (!dados || typeof dados !== 'object') {
        return { texto: null, autor: '', id: null };
    }

    const texto =
        dados.texto ??
        dados.text ??
        dados.msg ??
        dados.mensagem ??
        dados.conteudo ??
        dados.message ??
        null;

    const autor =
        dados.autor ??
        dados.author ??
        dados.nome ??
        dados.user ??
        dados.remetente ??
        '';

    return {
        texto: typeof texto === 'string' ? texto : null,
        autor: String(autor),
        id: dados.id ?? null
    };
}

function montarRespostaNoMesmoFormato(modeloOriginal, textoResposta) {
    const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const base = {
        id: crypto.randomUUID(),
        texto: textoResposta,
        text: textoResposta,
        msg: textoResposta,
        autor: AUTOR_SISTEMA,
        author: AUTOR_SISTEMA,
        nome: AUTOR_SISTEMA,
        hora,
        timestamp: Date.now()
    };

    if (modeloOriginal && typeof modeloOriginal === 'object') {
        return { ...modeloOriginal, ...base };
    }
    return base;
}

function resolverSalaAlvo(textoNormalizado) {
    const matchSala = textoNormalizado.match(/^sala\s+0?(\d{1,2})\s+(.+)$/);
    if (matchSala) {
        const idSala = String(parseInt(matchSala[1], 10));
        return {
            config: obterConfigSala(idSala),
            comando: matchSala[2].trim()
        };
    }

    return {
        config: obterConfigSala('1'),
        comando: textoNormalizado
    };
}

function sincronizarStorageLocal(nomeSala, statusEsp) {
    if (!nomeSala || !statusEsp) return;
    const estadoAtual = {
        porta: statusEsp.tranca === 'destrancado',
        iluminacao: Boolean(statusEsp.luz),
        ar1: [
            Boolean(statusEsp.ar1?.ligado),
            Math.round(statusEsp.ar1?.temperatura ?? 23)
        ],
        ar2: [
            Boolean(statusEsp.ar2?.ligado),
            Math.round(statusEsp.ar2?.temperatura ?? 23)
        ]
    };
    localStorage.setItem(nomeSala, JSON.stringify(estadoAtual));
}

async function consultarStatusESP(config) {
    const res = await fetch(`${config.ip}/status`, {
        signal: AbortSignal.timeout(3000)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const dados = await res.json();
    sincronizarStorageLocal(config.nome, dados);
    return dados;
}

async function enviarPostESP(config, rota, payload) {
    const res = await fetch(`${config.ip}${rota}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(3000)
    });
    if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.erro || `HTTP ${res.status}`);
    }
    return res.json().catch(() => ({ status: 'ok' }));
}

function formatarRelatorioStatus(nomeSala, s) {
    const luz = s.luz ? 'Ligada' : 'Desligada';
    const porta = s.tranca === 'destrancado' ? 'Destrancada' : 'Trancada';
    const presenca = s.presenca ? 'Detectada' : 'Ausente';
    const ar1 = s.ar1?.ligado ? `Ligado (${Math.round(s.ar1.temperatura)}°C)` : 'Desligado';
    const ar2 = s.ar2?.ligado ? `Ligado (${Math.round(s.ar2.temperatura)}°C)` : 'Desligado';

    return [
        `[${nomeSala}] Status atual:`,
        `• Luz: ${luz}`,
        `• Porta: ${porta}`,
        `• Presença: ${presenca}`,
        `• Ar 01: ${ar1}`,
        `• Ar 02: ${ar2}`
    ].join('\n');
}

async function processarComandoChat(textoBruto) {
    const semBarra = textoBruto.trim().replace(/^\/+/, '');
    const normalizado = normalizarTexto(semBarra);
    if (!normalizado) return null;

    const { config, comando } = resolverSalaAlvo(normalizado);
    if (!config || !config.ip) {
        return 'Sala não encontrada na configuração.';
    }

    if (comando === 'ajuda' || comando === 'comandos' || comando === '?') {
        return [
            'Comandos disponíveis (opcional prefixar com "sala 01"):',
            '• status',
            '• luz ligar | luz desligar',
            '• porta abrir | porta fechar',
            '• ar 1 ligar | ar 1 desligar | ar 1 22',
            '• ar 2 ligar | ar 2 desligar | ar 2 22'
        ].join('\n');
    }

    if (comando === 'status' || comando === 'estado') {
        const status = await consultarStatusESP(config);
        return formatarRelatorioStatus(config.nome, status);
    }

    if (/^(luz\s+(ligar|on)|ligar\s+luz)$/.test(comando)) {
        await enviarPostESP(config, '/luz', { ligar: true });
        await consultarStatusESP(config).catch(() => {});
        return `[${config.nome}] Iluminação ligada.`;
    }
    if (/^(luz\s+(desligar|off)|desligar\s+luz)$/.test(comando)) {
        await enviarPostESP(config, '/luz', { ligar: false });
        await consultarStatusESP(config).catch(() => {});
        return `[${config.nome}] Iluminação desligada.`;
    }

    if (/^((porta|tranca)\s+(abrir|destrancar)|(abrir|destrancar)\s+(porta|tranca)|destrancar)$/.test(comando)) {
        await enviarPostESP(config, '/tranca', { destrancar: true });
        await consultarStatusESP(config).catch(() => {});
        return `[${config.nome}] Porta destrancada.`;
    }
    if (/^((porta|tranca)\s+(fechar|trancar)|(fechar|trancar)\s+(porta|tranca)|trancar)$/.test(comando)) {
        await enviarPostESP(config, '/tranca', { destrancar: false });
        await consultarStatusESP(config).catch(() => {});
        return `[${config.nome}] Porta trancada.`;
    }

    const matchAr = comando.match(/^ar\s*0?([12])\s+(ligar|on|desligar|off|\d{2})\s*c?$/);
    if (matchAr) {
        const idAr = parseInt(matchAr[1], 10);
        const acao = matchAr[2];

        if (acao === 'desligar' || acao === 'off') {
            await enviarPostESP(config, '/ar', { id: idAr, ligar: false });
            await consultarStatusESP(config).catch(() => {});
            return `[${config.nome}] Ar-Condicionado 0${idAr} desligado.`;
        }

        if (acao === 'ligar' || acao === 'on') {
            await enviarPostESP(config, '/ar', { id: idAr, ligar: true });
            await consultarStatusESP(config).catch(() => {});
            return `[${config.nome}] Ar-Condicionado 0${idAr} ligado.`;
        }

        const temp = Math.min(TEMP_MAX, Math.max(TEMP_MIN, parseInt(acao, 10)));
        await enviarPostESP(config, '/ar', { id: idAr, ligar: true, temperatura: temp });
        await consultarStatusESP(config).catch(() => {});
        return `[${config.nome}] Ar-Condicionado 0${idAr} ajustado para ${temp}°C.`;
    }

    return null;
}

async function iniciarPonteChat() {
    atualizarBadgeBridge('Chat: Conectando...', 'conectando');

    try {
        const params = new URLSearchParams(window.location.search);
        const roomId = params.get('salaChat') || await descobrirSalaPorIP();

        const room = joinRoom({ appId: APP_ID }, roomId);
        const canalHistorico = await criarCanalAcao(room, 'historico');

        canalHistorico.get((lista) => {
            if (!Array.isArray(lista)) return;
            for (const item of lista) {
                if (item?.id) mensagensProcessadas.add(item.id);
            }
        });

        const nomesCanais = ['mensagem', 'msg', 'chat'];
        for (const nomeCanal of nomesCanais) {
            const canal = await criarCanalAcao(room, nomeCanal);

            canal.get(async (bruto, peerId) => {
                let dados = bruto;
                if (typeof bruto === 'string') {
                    try {
                        dados = JSON.parse(bruto);
                    } catch (_) {
                        dados = bruto;
                    }
                }

                console.log(`[Bridge Chat][${nomeCanal}] Recebido de ${peerId}:`, dados);
                atualizarBadgeBridge(`Chat: Sinal (${nomeCanal})`, 'online');

                const { texto, autor, id } = extrairConteudoMensagem(dados);
                if (!texto || autor === AUTOR_SISTEMA) return;

                if (id) {
                    if (mensagensProcessadas.has(id)) return;
                    mensagensProcessadas.add(id);
                }

                atualizarBadgeBridge(`Chat: "${texto.slice(0, 14)}"`, 'online');

                try {
                    const resposta = await processarComandoChat(texto);
                    if (resposta) {
                        const payload = montarRespostaNoMesmoFormato(dados, resposta);
                        await canal.send(typeof bruto === 'string' ? resposta : payload);
                    }
                } catch (erro) {
                    const payloadErro = montarRespostaNoMesmoFormato(
                        dados,
                        `Erro ao comunicar com o ESP32: ${erro.message}`
                    );
                    await canal.send(typeof bruto === 'string' ? payloadErro.texto : payloadErro);
                }
            });
        }

        atualizarBadgeBridge(`Chat: Sala ${roomId}`, 'online', `Conectado na sala ${roomId}`);

        room.onPeerJoin((peerId) => {
            paresConectados.add(peerId);
            atualizarBadgeBridge(`Chat: ${paresConectados.size} conectado(s)`, 'online');
        });

        room.onPeerLeave((peerId) => {
            paresConectados.delete(peerId);
            const texto = paresConectados.size > 0
                ? `Chat: ${paresConectados.size} conectado(s)`
                : `Chat: Sala ${roomId}`;
            atualizarBadgeBridge(texto, 'online');
        });
    } catch (erro) {
        console.error('[Bridge Chat] Falha ao iniciar Trystero:', erro);
        atualizarBadgeBridge('Chat: Offline', 'offline', erro?.message || 'Erro desconhecido');
    }
}

iniciarPonteChat();
