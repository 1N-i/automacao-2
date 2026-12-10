const TEMP_MIN = 16;
const TEMP_MAX = 30;

// 1. Tratamento da URL, configuração da sala e definição de 'tituloFormatado'
const parametros = new URLSearchParams(window.location.search);
const nomeSala = parametros.get('sala');

const configSalaAtual = (typeof obterConfigSala === "function")
    ? obterConfigSala(nomeSala || "1")
    : null;

let tituloFormatado = "Sala --";

if (nomeSala) {
    if (!isNaN(nomeSala)) {
        tituloFormatado = `Sala ${nomeSala.padStart(2, '0')}`;
    } else {
        tituloFormatado = nomeSala.replace(/_/g, ' ');
    }
    document.getElementById('salaNum').innerText = tituloFormatado;
    document.title = `${tituloFormatado} - Automação IFRJ`;
}

// Recupera IPs manuais caso .local falhe na rede atual
const chaveHosts = `hosts_${tituloFormatado}`;
let hostsSalvos = JSON.parse(localStorage.getItem(chaveHosts)) || {};

let IP_ESP32 = hostsSalvos.ip || configSalaAtual?.ip || "http://esp32-sala05.local";
let IP_ESP32_CAM = hostsSalvos.cam || configSalaAtual?.cam || "http://cam-sala05.local:81/stream";

// 2. Recuperação do estado do localStorage de forma segura no escopo global
const statusSalvo = JSON.parse(localStorage.getItem(tituloFormatado));

// Declaração global das variáveis de estado da sala
let portaVR = statusSalvo ? statusSalvo.porta : false;
let luzVR = statusSalvo ? statusSalvo.iluminacao : false;

let ar1VR = statusSalvo ? statusSalvo.ar1[0] : false;
let tempAr1 = statusSalvo ? statusSalvo.ar1[1] : 23;
let timerTemp1 = null;

let ar2VR = statusSalvo ? statusSalvo.ar2[0] : false;
let tempAr2 = statusSalvo ? statusSalvo.ar2[1] : 23;
let timerTemp2 = null;

// Função auxiliar para salvar o estado atual no localStorage da sala específica
function salvarEstadoLocal() {
    const estadoAtual = {
        porta: portaVR,
        iluminacao: luzVR,
        ar1: [ar1VR, tempAr1],
        ar2: [ar2VR, tempAr2]
    };
    localStorage.setItem(tituloFormatado, JSON.stringify(estadoAtual));
}

// Elementos de UI
const portaBtn = document.getElementById("btnPorta");
const portaBadge = document.getElementById("badgePorta");
const portaIcon = document.getElementById("iconPorta");

const luzBtn = document.getElementById("btnLuz");
const luzBadge = document.getElementById("badgeLuz");
const luzIcon = document.getElementById("iconLuz");

const connectionStatus = document.getElementById("connectionStatus");
const statusText = document.getElementById("statusText");

// Permite clicar no badge "Offline" para informar o IP caso .local seja bloqueado pela rede
if (connectionStatus) {
    connectionStatus.style.cursor = "pointer";
    connectionStatus.title = "Clique para definir o IP manual caso o .local não responda";
    connectionStatus.addEventListener("click", () => {
        const atual = IP_ESP32.replace(/^https?:\/\//, "");
        const novo = prompt(`Endereço do ESP32 (${tituloFormatado}):\n(Deixe vazio para voltar ao padrão .local)`, atual);
        if (novo === null) return;
        const limpo = novo.trim();
        if (limpo === "") {
            delete hostsSalvos.ip;
            IP_ESP32 = configSalaAtual?.ip || "http://esp32-sala05.local";
        } else {
            IP_ESP32 = limpo.startsWith("http") ? limpo : `http://${limpo}`;
            hostsSalvos.ip = IP_ESP32;
        }
        localStorage.setItem(chaveHosts, JSON.stringify(hostsSalvos));
        atualizarStatus();
    });
}

function showToast(message, isError = false) {
    const toast = document.getElementById("toast");
    toast.innerText = message;
    toast.className = `toast show ${isError ? 'error' : ''}`;
    setTimeout(() => {
        toast.className = "toast";
    }, 3000);
}

function renderPorta() {
    if (!portaVR) {
        portaBtn.innerText = "Abrir Porta";
        portaBtn.classList.remove("active");
        portaBadge.innerText = "TRANCADA";
        portaBadge.className = "badge badge-fechada";
        portaIcon.innerText = "lock";
        portaIcon.style.color = "var(--danger)";
    } else {
        portaBtn.innerText = "Fechar Porta";
        portaBtn.classList.add("active");
        portaBadge.innerText = "DESTRANCADA";
        portaBadge.className = "badge badge-aberta";
        portaIcon.innerText = "lock_open";
        portaIcon.style.color = "var(--success)";
    }
}

function renderLuz() {
    if (!luzVR) {
        luzBtn.innerText = "Ligar Luz";
        luzBtn.classList.remove("active");
        luzBadge.innerText = "DESLIGADA";
        luzBadge.className = "badge badge-desligado";
        luzIcon.innerText = "lightbulb";
        luzIcon.style.color = "var(--text-muted)";
    } else {
        luzBtn.innerText = "Desligar Luz";
        luzBtn.classList.add("active");
        luzBadge.innerText = "LIGADA";
        luzBadge.className = "badge badge-ligado";
        luzIcon.innerText = "lightbulb";
        luzIcon.style.color = "#eab308";
    }
}

function renderAr(id) {
    const isAr1 = id === 1;
    const arVR = isAr1 ? ar1VR : ar2VR;
    const tempAr = isAr1 ? tempAr1 : tempAr2;
    const arBtn = document.getElementById(isAr1 ? "btnAr1" : "btnAr2");
    const arBadge = document.getElementById(isAr1 ? "badgeAr1" : "badgeAr2");
    const arIcon = document.getElementById(isAr1 ? "iconAr1" : "iconAr2");
    const tempDisplay = document.getElementById(isAr1 ? "tempAr1" : "tempAr2");

    if (!arVR) {
        arBtn.innerText = `Ligar Ar 0${id}`;
        arBtn.classList.remove("active");
        arBadge.innerText = "DESLIGADO";
        arBadge.className = "badge badge-desligado";
        arIcon.style.color = "var(--text-muted)";
    } else {
        arBtn.innerText = `Desligar Ar 0${id}`;
        arBtn.classList.add("active");
        arBadge.innerText = "LIGADO";
        arBadge.className = "badge badge-ligado";
        arIcon.style.color = "var(--info)";
    }
    tempDisplay.innerText = tempAr;
}

async function enviarComando(rota, corpo) {
    try {
        const resposta = await fetch(`${IP_ESP32}${rota}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(corpo)
        });

        if (!resposta.ok) {
            const dados = await resposta.json().catch(() => ({}));
            throw new Error(dados.erro || `HTTP ${resposta.status}`);
        }
        setConexaoStatus(true);
    } catch (erro) {
        setConexaoStatus(false);
        throw erro;
    }
}

async function atualizarStatus() {
    if (timerTemp1 || timerTemp2) return;

    try {
        const resposta = await fetch(`${IP_ESP32}/status`, { signal: AbortSignal.timeout(3000) });
        const status = await resposta.json();

        luzVR = status.luz;
        portaVR = status.tranca === "destrancado";

        if (status.ar1) {
            ar1VR = status.ar1.ligado;
            tempAr1 = Math.round(status.ar1.temperatura);
        }
        if (status.ar2) {
            ar2VR = status.ar2.ligado;
            tempAr2 = Math.round(status.ar2.temperatura);
        }

        renderPorta();
        renderLuz();
        renderAr(1);
        renderAr(2);
        setConexaoStatus(true);
        
        salvarEstadoLocal();
    } catch (erro) {
        setConexaoStatus(false);
        console.warn("Falha na sincronização com o ESP32:", erro);
    }
}

function setConexaoStatus(online) {
    if (online) {
        connectionStatus.className = "connection-status conectado";
        statusText.innerText = "Online";
    } else {
        connectionStatus.className = "connection-status desconnectado";
        statusText.innerText = "Offline";
    }
}

async function abrirPorta() {
    portaVR = !portaVR;
    renderPorta();
    salvarEstadoLocal();
    try {
        await enviarComando("/tranca", { destrancar: portaVR });
        showToast(portaVR ? "Porta destrancada!" : "Porta trancada!");
    } catch (erro) {
        portaVR = !portaVR;
        renderPorta();
        salvarEstadoLocal();
        showToast("Erro ao acionar porta.", true);
    }
}

async function ligarLuz() {
    luzVR = !luzVR;
    renderLuz();
    salvarEstadoLocal();
    try {
        await enviarComando("/luz", { ligar: luzVR });
        showToast(luzVR ? "Luzes ligadas!" : "Luzes desligadas!");
    } catch (erro) {
        luzVR = !luzVR;
        renderLuz();
        salvarEstadoLocal();
        showToast("Erro ao acionar iluminação.", true);
    }
}

async function ligarAr(id) {
    if (id === 1) {
        ar1VR = !ar1VR;
        renderAr(1);
        salvarEstadoLocal();
        try {
            await enviarComando("/ar", { id: 1, ligar: ar1VR, temperatura: tempAr1 });
            showToast(ar1VR ? "Ar 01 ligado!" : "Ar 01 desligado!");
        } catch (erro) {
            ar1VR = !ar1VR;
            renderAr(1);
            salvarEstadoLocal();
            showToast("Erro ao acionar Ar 01.", true);
        }
    } else {
        ar2VR = !ar2VR;
        renderAr(2);
        salvarEstadoLocal();
        try {
            await enviarComando("/ar", { id: 2, ligar: ar2VR, temperatura: tempAr2 });
            showToast(ar2VR ? "Ar 02 ligado!" : "Ar 02 desligado!");
        } catch (erro) {
            ar2VR = !ar2VR;
            renderAr(2);
            salvarEstadoLocal();
            showToast("Erro ao acionar Ar 02.", true);
        }
    }
}

function mudarTemp(id, delta) {
    if (id === 1) {
        tempAr1 = Math.min(TEMP_MAX, Math.max(TEMP_MIN, tempAr1 + delta));
        renderAr(1);
        salvarEstadoLocal();
        if (!ar1VR) return;

        clearTimeout(timerTemp1);
        timerTemp1 = setTimeout(async () => {
            try {
                await enviarComando("/ar", { id: 1, ligar: true, temperatura: tempAr1 });
                showToast(`Ar 01 ajustado para ${tempAr1}°C`);
            } catch (erro) {
                showToast("Erro ao mudar temperatura do Ar 01.", true);
            } finally {
                timerTemp1 = null;
            }
        }, 500);
    } else {
        tempAr2 = Math.min(TEMP_MAX, Math.max(TEMP_MIN, tempAr2 + delta));
        renderAr(2);
        salvarEstadoLocal();
        if (!ar2VR) return;

        clearTimeout(timerTemp2);
        timerTemp2 = setTimeout(async () => {
            try {
                await enviarComando("/ar", { id: 2, ligar: true, temperatura: tempAr2 });
                showToast(`Ar 02 ajustado para ${tempAr2}°C`);
            } catch (erro) {
                showToast("Erro ao mudar temperatura do Ar 02.", true);
            } finally {
                timerTemp2 = null;
            }
        }, 500);
    }
}

function monitoramento() {
    const modal = document.getElementById("modalCamera");
    const imgStream = document.getElementById("streamCamera");

    imgStream.onerror = () => {
        const atual = IP_ESP32_CAM.replace(/^https?:\/\//, "").replace(":81/stream", "");
        const novoIp = prompt(
            `Não foi possível carregar o vídeo em ${IP_ESP32_CAM}.\nDigite o IP da ESP32-CAM (ex: 192.168.43.202) ou deixe vazio para padrão .local:`,
            atual
        );
        if (novoIp === null) return;
        const limpo = novoIp.trim();
        if (limpo === "") {
            delete hostsSalvos.cam;
            IP_ESP32_CAM = configSalaAtual?.cam || "http://cam-sala05.local:81/stream";
        } else {
            const base = limpo.startsWith("http") ? limpo : `http://${limpo}`;
            IP_ESP32_CAM = base.includes(":81") ? base : `${base}:81/stream`;
            hostsSalvos.cam = IP_ESP32_CAM;
        }
        localStorage.setItem(chaveHosts, JSON.stringify(hostsSalvos));
        imgStream.src = IP_ESP32_CAM;
    };

    imgStream.src = IP_ESP32_CAM;
    modal.style.display = "flex";
}

function fecharMonitoramento() {
    const modal = document.getElementById("modalCamera");
    const imgStream = document.getElementById("streamCamera");
    imgStream.onerror = null;
    imgStream.src = "";
    modal.style.display = "none";
}

window.onclick = function(event) {
    const modal = document.getElementById("modalCamera");
    if (event.target === modal) {
        fecharMonitoramento();
    }
};

function voltar() {
    salvarEstadoLocal();
    window.location.href = "../index.html";
}

renderPorta();
renderLuz();
renderAr(1);
renderAr(2);

atualizarStatus();
window.addEventListener('esp32:statusAtualizado', (event) => {
    const { nomeSala: salaAtualizada, estado } = event.detail || {};
    if (!estado || salaAtualizada !== tituloFormatado) return;

    portaVR = estado.porta;
    luzVR = estado.iluminacao;
    ar1VR = estado.ar1[0];
    tempAr1 = estado.ar1[1];
    ar2VR = estado.ar2[0];
    tempAr2 = estado.ar2[1];

    renderPorta();
    renderLuz();
    renderAr(1);
    renderAr(2);
    setConexaoStatus(true);
});

setInterval(atualizarStatus, 5000);
