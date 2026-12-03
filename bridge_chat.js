import { joinRoom } from 'https://esm.sh/trystero@0.27.0';

const APP_ID = 'minichat-wifi-local';
const AUTOR_SISTEMA = 'Automação IFRJ';
const TEMP_MIN = 16;
const TEMP_MAX = 30;
const MAX_HISTORICO_VISIVEL = 6;

const STORAGE_HISTORICO_KEY = 'cotur_chat_historico_v1';
const STORAGE_IDS_KEY = 'cotur_chat_ids_processados_v1';
const STORAGE_NAO_LIDAS_KEY = 'cotur_chat_nao_lidas_v1';

const paresConectados = new Set();
let historicoMensagens = carregarJsonStorage(STORAGE_HISTORICO_KEY, []);
let mensagensProcessadas = new Set(carregarJsonStorage(STORAGE_IDS_KEY, []));
let naoLidas = Number(sessionStorage.getItem(STORAGE_NAO_LIDAS_KEY) || 0);
let drawerAberto = false;

function carregarJsonStorage(chave, fallback) {
    try {
        const bruto = sessionStorage.getItem(chave);
        return bruto ? JSON.parse(bruto) : fallback;
    } catch (_) {
        return fallback;
    }
}

function salvarEstadoChatSession() {
    sessionStorage.setItem(STORAGE_HISTORICO_KEY, JSON.stringify(historicoMensagens.slice(0, MAX_HISTORICO_VISIVEL)));
    sessionStorage.setItem(STORAGE_IDS_KEY, JSON.stringify(Array.from(mensagensProcessadas).slice(-100)));
    sessionStorage.setItem(STORAGE_NAO_LIDAS_KEY, String(naoLidas));
}

function injetarEstilosBridge() {
    if (document.getElementById('bridgeChatStyles')) return;
    const style = document.createElement('style');
    style.id = 'bridgeChatStyles';
    style.textContent = `
        #chatBridgeStatus {
            cursor: pointer;
            position: relative;
            user-select: none;
            transition: transform 0.15s ease, box-shadow 0.15s ease;
        }
        #chatBridgeStatus:hover {
            transform: translateY(-1px);
            box-shadow: 0 4px 10px rgba(0, 0, 0, 0.08);
        }
        .bridge-unread-pill {
            background-color: #dc2626;
            color: #ffffff;
            font-size: 0.75rem;
            font-weight: 700;
            padding: 1px 7px;
            border-radius: 999px;
            margin-left: 4px;
            display: none;
        }
        .bridge-unread-pill.visivel {
            display: inline-block;
        }
        .bridge-drawer {
            position: fixed;
            top: 76px;
            right: 24px;
            width: 380px;
            max-width: calc(100vw - 32px);
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 16px;
            box-shadow: 0 20px 30px -10px rgba(15, 23, 42, 0.22);
            z-index: 2500;
            display: none;
            flex-direction: column;
            overflow: hidden;
        }
        .bridge-drawer.aberto {
            display: flex;
        }
        .bridge-drawer-header {
            padding: 14px 16px;
            background: #f8fafc;
            border-bottom: 1px solid #e2e8f0;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        .bridge-drawer-header h4 {
            font-size: 0.95rem;
            font-weight: 700;
            color: #0f172a;
            margin: 0;
        }
        .bridge-drawer-close {
            background: transparent;
            border: none;
            font-size: 1.3rem;
            line-height: 1;
            color: #64748b;
            cursor: pointer;
            padding: 2px 6px;
        }
        .bridge-drawer-list {
            max-height: 360px;
            overflow-y: auto;
            padding: 12px;
            display: flex;
            flex-direction: column;
            gap: 10px;
        }
        .bridge-msg-item {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-left: 4px solid #64748b;
            border-radius: 10px;
            padding: 10px 12px;
            font-size: 0.88rem;
        }
        .bridge-msg-item.comando-ok {
            background: #f0fdf4;
            border-color: #bbf7d0;
            border-left-color: #16a34a;
        }
        .bridge-msg-item.comando-erro {
            background: #fef2f2;
            border-color: #fecaca;
            border-left-color: #dc2626;
        }
        .bridge-msg-meta {
            display: flex;
            justify-content: space-between;
            font-size: 0.78rem;
            font-weight: 600;
            color: #475569;
            margin-bottom: 4px;
        }
        .bridge-msg-texto {
            color: #0f172a;
            word-break: break-word;
        }
        .bridge-msg-resultado {
            margin-top: 6px;
            padding-top: 6px;
            border-top: 1px dashed rgba(100, 116, 139, 0.3);
            font-size: 0.8rem;
            color: #166534;
            white-space: pre-line;
        }
        .bridge-msg-item.comando-erro .bridge-msg-resultado {
            color: #991b1b;
        }
        .bridge-empty {
            text-align: center;
            color: #64748b;
            font-size: 0.88rem;
            padding: 20px 8px;
        }
        .bridge-global-toast {
            position: fixed;
            bottom: 24px;
            right: 24px;
            background: #0f172a;
            color: #ffffff;
            border-left: 5px solid #22c55e;
            padding: 14px 18px;
            border-radius: 12px;
            box-shadow: 0 12px 24px rgba(0, 0, 0, 0.22);
            z-index: 3000;
            max-width: 360px;
            font-size: 0.92rem;
            line-height: 1.35;
            opacity: 0;
            transform: translateY(16px);
            pointer-events: none;
            transition: opacity 0.25s ease, transform 0.25s ease;
        }
        .bridge-global-toast.visivel {
            opacity: 1;
            transform: translateY(0);
        }
        .bridge-global-toast.erro {
            border-left-color: #ef4444;
        }
    `;
    document.head.appendChild(style);
}

function inicializarUIBridge() {
    injetarEstilosBridge();

    const badge = document.getElementById('chatBridgeStatus');
    if (badge && !document.getElementById('bridgeUnreadPill')) {
        const pill = document.createElement('span');
        pill.id = 'bridgeUnreadPill';
        pill.className = 'bridge-unread-pill';
        badge.appendChild(pill);

        badge.addEventListener('click', (e) => {
            e.stopPropagation();
            alternarDrawerChat();
        });
    }

    if (!document.getElementById('bridgeChatDrawer')) {
        const drawer = document.createElement('aside');
        drawer.id = 'bridgeChatDrawer';
        drawer.className = 'bridge-drawer';
        drawer.innerHTML = `
            <div class="bridge-drawer-header">
                <h4>Últimas mensagens do Chat (máx. 6)</h4>
                <button type="button" class="bridge-drawer-close" aria-label="Fechar">&times;</button>
            </div>
            <div id="bridgeDrawerList" class="bridge-drawer-list"></div>
        `;
        document.body.appendChild(drawer);

        drawer.querySelector('.bridge-drawer-close').addEventListener('click', () => {
            fecharDrawerChat();
        });

        document.addEventListener('click', (e) => {
            if (drawerAberto && !drawer.contains(e.target) && badge && !badge.contains(e.target)) {
                fecharDrawerChat();
            }
        });
    }

    if (!document.getElementById('bridgeGlobalToast')) {
        const toast = document.createElement('div');
        toast.id = 'bridgeGlobalToast';
        toast.className = 'bridge-global-toast';
        document.body.appendChild(toast);
    }

    atualizarContadorNaoLidas();
    renderizarHistoricoDrawer();
}

function alternarDrawerChat() {
    const drawer = document.getElementById('bridgeChatDrawer');
    if (!drawer) return;
    drawerAberto = !drawerAberto;
    drawer.classList.toggle('aberto', drawerAberto);
    if (drawerAberto) {
        naoLidas = 0;
        salvarEstadoChatSession();
        atualizarContadorNaoLidas();
        renderizarHistoricoDrawer();
    }
}

function fecharDrawerChat() {
    const drawer = document.getElementById('bridgeChatDrawer');
    if (!drawer) return;
    drawerAberto = false;
    drawer.classList.remove('aberto');
}

function atualizarContadorNaoLidas() {
    const pill = document.getElementById('bridgeUnreadPill');
    if (!pill) return;
    if (naoLidas > 0) {
        pill.innerText = `+${naoLidas}`;
        pill.classList.add('visivel');
    } else {
        pill.classList.remove('visivel');
    }
}

function escaparHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function renderizarHistoricoDrawer() {
    const listaEl = document.getElementById('bridgeDrawerList');
    if (!listaEl) return;

    if (!historicoMensagens.length) {
        listaEl.innerHTML = '<div class="bridge-empty">Nenhuma mensagem recebida nesta sessão.</div>';
        return;
    }

    listaEl.innerHTML = historicoMensagens
        .map((item) => {
            const classeTipo = item.tipo === 'ok'
                ? 'comando-ok'
                : item.tipo === 'erro'
                    ? 'comando-erro'
                    : '';

            const blocoResultado = item.resultado
                ? `<div class="bridge-msg-resultado">${escaparHtml(item.resultado)}</div>`
                : '';

            return `
                <div class="bridge-msg-item ${classeTipo}">
                    <div class="bridge-msg-meta">
                        <span>${escaparHtml(item.autor || 'Professor')}</span>
                        <span>${escaparHtml(item.hora || '')}</span>
                    </div>
                    <div class="bridge-msg-texto">${escaparHtml(item.texto)}</div>
                    ${blocoResultado}
                </div>
            `;
        })
        .join('');
}

function registrarMensagemNoPainel(entry) {
    historicoMensagens.unshift(entry);
    if (historicoMensagens.length > MAX_HISTORICO_VISIVEL) {
        historicoMensagens = historicoMensagens.slice(0, MAX_HISTORICO_VISIVEL);
    }

    if (!drawerAberto) {
        naoLidas = Math.min(MAX_HISTORICO_VISIVEL, naoLidas + 1);
    }

    salvarEstadoChatSession();
    atualizarContadorNaoLidas();
    renderizarHistoricoDrawer();
}

function tocarAvisoSonoro() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.18);
    } catch (_) {
        // Ignora se o navegador bloquear áudio automático antes de interação
    }
}

let timerToastGlobal = null;
function notificarOperadorCotur(titulo, detalhe, isErro = false) {
    const toast = document.getElementById('bridgeGlobalToast');
    if (toast) {
        toast.className = `bridge-global-toast visivel ${isErro ? 'erro' : ''}`;
        toast.innerHTML = `<strong>${escaparHtml(titulo)}</strong><br>${escaparHtml(detalhe)}`;
        clearTimeout(timerToastGlobal);
        timerToastGlobal = setTimeout(() => {
            toast.classList.remove('visivel');
        }, 5000);
    }
    tocarAvisoSonoro();
}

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
    const cachedRoom = sessionStorage.getItem('cotur_chat_room_id');
    if (cachedRoom) return cachedRoom;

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
            if (ip) {
                const roomId = ip.replace(/\./g, '-');
                sessionStorage.setItem('cotur_chat_room_id', roomId);
                return roomId;
            }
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
        return { texto: dados, autor: 'Professor', id: null };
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
        'Professor';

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
            idSala,
            config: obterConfigSala(idSala),
            comando: matchSala[2].trim()
        };
    }

    // Se estiver dentro da página de uma sala específica, usa ela como padrão; senão Sala 01
    const paramsUrl = new URLSearchParams(window.location.search);
    const salaAtualUrl = paramsUrl.get('sala') || '1';

    return {
        idSala: salaAtualUrl,
        config: obterConfigSala(salaAtualUrl),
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

    // Notifica imediatamente a tela da sala caso ela esteja aberta no navegador
    window.dispatchEvent(new CustomEvent('esp32:statusAtualizado', {
        detail: { nomeSala, estado: estadoAtual, statusBruto: statusEsp }
    }));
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
        return { resposta: 'Sala não encontrada na configuração.', executouAcao: false };
    }

    if (comando === 'ajuda' || comando === 'comandos' || comando === '?') {
        return {
            executouAcao: false,
            resposta: [
                'Comandos disponíveis (opcional prefixar com "sala 01"):',
                '• status',
                '• luz ligar | luz desligar',
                '• porta abrir | porta fechar',
                '• ar 1 ligar | ar 1 desligar | ar 1 22',
                '• ar 2 ligar | ar 2 desligar | ar 2 22'
            ].join('\n')
        };
    }

    if (comando === 'status' || comando === 'estado') {
        const status = await consultarStatusESP(config);
        return {
            executouAcao: false,
            resposta: formatarRelatorioStatus(config.nome, status)
        };
    }

    if (/^(luz\s+(ligar|on)|ligar\s+luz)$/.test(comando)) {
        await enviarPostESP(config, '/luz', { ligar: true });
        await consultarStatusESP(config).catch(() => {});
        return { executouAcao: true, resposta: `[${config.nome}] Iluminação ligada.` };
    }
    if (/^(luz\s+(desligar|off)|desligar\s+luz)$/.test(comando)) {
        await enviarPostESP(config, '/luz', { ligar: false });
        await consultarStatusESP(config).catch(() => {});
        return { executouAcao: true, resposta: `[${config.nome}] Iluminação desligada.` };
    }

    if (/^((porta|tranca)\s+(abrir|destrancar)|(abrir|destrancar)\s+(porta|tranca)|destrancar)$/.test(comando)) {
        await enviarPostESP(config, '/tranca', { destrancar: true });
        await consultarStatusESP(config).catch(() => {});
        return { executouAcao: true, resposta: `[${config.nome}] Porta destrancada.` };
    }
    if (/^((porta|tranca)\s+(fechar|trancar)|(fechar|trancar)\s+(porta|tranca)|trancar)$/.test(comando)) {
        await enviarPostESP(config, '/tranca', { destrancar: false });
        await consultarStatusESP(config).catch(() => {});
        return { executouAcao: true, resposta: `[${config.nome}] Porta trancada.` };
    }

    const matchAr = comando.match(/^ar\s*0?([12])\s+(ligar|on|desligar|off|\d{2})\s*c?$/);
    if (matchAr) {
        const idAr = parseInt(matchAr[1], 10);
        const acao = matchAr[2];

        if (acao === 'desligar' || acao === 'off') {
            await enviarPostESP(config, '/ar', { id: idAr, ligar: false });
            await consultarStatusESP(config).catch(() => {});
            return { executouAcao: true, resposta: `[${config.nome}] Ar-Condicionado 0${idAr} desligado.` };
        }

        if (acao === 'ligar' || acao === 'on') {
            await enviarPostESP(config, '/ar', { id: idAr, ligar: true });
            await consultarStatusESP(config).catch(() => {});
            return { executouAcao: true, resposta: `[${config.nome}] Ar-Condicionado 0${idAr} ligado.` };
        }

        const temp = Math.min(TEMP_MAX, Math.max(TEMP_MIN, parseInt(acao, 10)));
        await enviarPostESP(config, '/ar', { id: idAr, ligar: true, temperatura: temp });
        await consultarStatusESP(config).catch(() => {});
        return { executouAcao: true, resposta: `[${config.nome}] Ar-Condicionado 0${idAr} ajustado para ${temp}°C.` };
    }

    return null;
}

async function iniciarPonteChat() {
    inicializarUIBridge();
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
            salvarEstadoChatSession();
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

                const { texto, autor, id } = extrairConteudoMensagem(dados);
                if (!texto || autor === AUTOR_SISTEMA) return;

                if (id) {
                    if (mensagensProcessadas.has(id)) return;
                    mensagensProcessadas.add(id);
                }

                const horaAtual = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                atualizarBadgeBridge(`Chat: ${autor} (${horaAtual})`, 'online');

                try {
                    const retorno = await processarComandoChat(texto);

                    if (retorno) {
                        registrarMensagemNoPainel({
                            autor,
                            hora: horaAtual,
                            texto,
                            tipo: 'ok',
                            resultado: retorno.resposta
                        });

                        if (retorno.executouAcao) {
                            notificarOperadorCotur(`Comando executado (${autor})`, retorno.resposta, false);
                        }

                        const payload = montarRespostaNoMesmoFormato(dados, retorno.resposta);
                        await canal.send(typeof bruto === 'string' ? retorno.resposta : payload);
                    } else {
                        // Mensagem comum (não comando) também fica visível nas últimas 6
                        registrarMensagemNoPainel({
                            autor,
                            hora: horaAtual,
                            texto,
                            tipo: 'info',
                            resultado: ''
                        });
                    }
                } catch (erro) {
                    const msgErro = `Erro ao comunicar com o ESP32: ${erro.message}`;
                    registrarMensagemNoPainel({
                        autor,
                        hora: horaAtual,
                        texto,
                        tipo: 'erro',
                        resultado: msgErro
                    });
                    notificarOperadorCotur(`Falha no comando de ${autor}`, msgErro, true);

                    const payloadErro = montarRespostaNoMesmoFormato(dados, msgErro);
                    await canal.send(typeof bruto === 'string' ? payloadErro.texto : payloadErro);
                }
            });
        }

        atualizarBadgeBridge(`Chat: Sala ${roomId}`, 'online', 'Clique para ver as últimas 6 mensagens');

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
