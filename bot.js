// BotMOTORISTA v1.3 - by Lucas



const axios = require('axios');
const wppconnect = require('@wppconnect-team/wppconnect');

// ================= CONFIGURAÇÕES =================
const TEMPO_MODO_HUMANO = 15 * 60 * 1000;
const TEMPO_MENU = 15 * 60 * 1000;

// ================= CONTROLE GLOBAL =================
let botPausado = false;
let botPausadoAte = null;

const estados = {};

// ================= MENU =================
const MENU = `
👋 Olá! Seja bem-vindo(a).

Sou o assistente automático do Lucas - Motorista Particular.

No momento Lucas está dirigindo e não consegue responder, mas vou te ajudar 🙂

Digite o número para selecionar uma das opções.

1️⃣ Solicitar orçamento
2️⃣ Agendamento de corrida
3️⃣ Falar diretamente com Lucas
4️⃣ Sobre
`;

// ================= FUNÇÕES AUX =================
function calcularTempoPause(texto) {
  const match = texto.match(/\/pause\s+(\d+)([mh]?)/);
  if (!match) return null;

  const valor = parseInt(match[1]);
  const tipo = match[2];

  if (tipo === 'h') return valor * 60 * 60 * 1000;
  return valor * 60 * 1000;
}

// ================= START =================
wppconnect.create({
  session: 'lucas-motorista',
  catchQR: () => console.log('📲 Escaneie o QR Code')
}).then(client => start(client));

function start(client) {
  client.onMessage(async (message) => {

    // 🚫 IGNORA STATUS
    if (message.from === 'status@broadcast' || message.isStatusMsg) return;

    // 🚫 IGNORA GRUPOS
    if (message.isGroupMsg) return;

    // ================= COMANDOS DO LUCAS =================
    if (message.fromMe) {
      const numero = message.to || message.from;
      const textoCmd = message.body?.toLowerCase();

      if (textoCmd === '/resume') {
        botPausado = false;
        botPausadoAte = null;
        await client.sendText(numero, '▶️ Bot reativado.');
        return;
      }

      if (textoCmd === '/status') {
        await client.sendText(
          numero,
          `📊 Status: ${botPausado ? '⏸️ Pausado' : '▶️ Ativo'}`
        );
        return;
      }

      if (textoCmd.startsWith('/pause')) {
        const tempo = calcularTempoPause(textoCmd);
        if (!tempo) {
          await client.sendText(numero, 'Uso: /pause 1h | /pause 30m');
          return;
        }
        botPausado = true;
        botPausadoAte = Date.now() + tempo;
        await client.sendText(numero, '⏸️ Bot pausado temporariamente.');
        return;
      }

      // ativa modo humano
      estados[numero] = estados[numero] || {};
      estados[numero].modoHumano = true;
      estados[numero].humanoAte = Date.now() + TEMPO_MODO_HUMANO;
      estados[numero].avisoHumanoEnviado = false;
      return;
    }

    const numero = message.from;
    const texto = message.body?.trim() || '';
    const agora = Date.now();

    // ================= DETECÇÃO DE MÍDIA =================
    const tiposMidia = ['ptt', 'audio', 'image', 'video', 'document', 'sticker'];
    if (tiposMidia.includes(message.type)) {
      estados[numero] = estados[numero] || {};
      if (!estados[numero].midiaAvisada) {
        await client.sendText(
          numero,
          '📎 Recebi seu áudio ou arquivo.\nNo momento o atendimento automático funciona apenas por texto.'
        );
        estados[numero].midiaAvisada = true;
      }
      return;
    }

    // ================= PAUSA TEMPORIZADA =================
    if (botPausado && botPausadoAte && agora > botPausadoAte) {
      botPausado = false;
      botPausadoAte = null;
    }
    if (botPausado) return;

    // ================= MODO HUMANO =================
    if (estados[numero]?.modoHumano) {
      if (!estados[numero].avisoHumanoEnviado) {
        await client.sendText(
          numero,
          '👤 Atendimento humano em andamento.\nAssim que possível, Lucas irá te responder.'
        );
        estados[numero].avisoHumanoEnviado = true;
      }
      if (agora < estados[numero].humanoAte) return;

      estados[numero].modoHumano = false;
      estados[numero].humanoAte = null;
      estados[numero].avisoHumanoEnviado = false;
      estados[numero].etapa = 'menu';
    }

    // ================= PRIMEIRO CONTATO =================
    if (!estados[numero]) {
      estados[numero] = {
        etapa: 'menu',
        ultimaMsg: agora,
        menuJaEnviado: true,
        avisoMenuInvalidoEnviado: false
      };
      await client.sendText(numero, MENU);
      return;
    }

    // ================= INATIVIDADE =================
    const tempoSemFalar = agora - estados[numero].ultimaMsg;
    estados[numero].ultimaMsg = agora;

    if (tempoSemFalar > TEMPO_MENU) {
      estados[numero].etapa = 'menu';
      estados[numero].menuJaEnviado = true;
      estados[numero].midiaAvisada = false;
      estados[numero].avisoMenuInvalidoEnviado = false;
      await client.sendText(numero, MENU);
      return;
    }

    const estado = estados[numero];

    // ================= VOLTAR AO MENU =================
    if (['0', 'menu', 'voltar'].includes(texto.toLowerCase())) {
      estado.etapa = 'menu';
      estado.avisoMenuInvalidoEnviado = false;
      estado.ultimaMsg = agora;
      await client.sendText(numero, MENU);
      return;
    }

    // ================= FLUXO PRINCIPAL =================
    switch (estado.etapa) {

      case 'menu':
        if (texto === '1') {
          estado.etapa = 'orc_saida';
          await client.sendText(numero, '📍 Local de saída:');
        }
        else if (texto === '2') {
          estado.etapa = 'ag_data';
          await client.sendText(numero, '📅 Data da corrida (DD/MM/AAAA):');
        }
        else if (texto === '3') {
          estado.etapa = 'humano';
          await client.sendText(numero, '👍 Vou te direcionar para o Lucas.');
        }
        else if (texto === '4') {
          await client.sendText(
            numero,
            '🚗 Sou Lucas, motorista particular há mais de 5 anos atendendo Rio Claro e região.'
          );
        }
        else {
          if (!estado.avisoMenuInvalidoEnviado) {
            await client.sendText(
              numero,
              '❗ Escolha uma opção digitando 1, 2, 3 ou 4.\nDigite *menu* para ver novamente.'
            );
            estado.avisoMenuInvalidoEnviado = true;
          }
        }
        break;

      // ===== ORÇAMENTO =====
      case 'orc_saida':
        estado.saida = texto;
        estado.etapa = 'orc_destino';
        await client.sendText(numero, '📍 Destino:');
        break;

      case 'orc_destino':
        estado.destino = texto;
        estado.etapa = 'orc_horario';
        await client.sendText(numero, '⏰ Horário desejado:');
        break;

      case 'orc_horario':
        estado.horario = texto;
        estado.etapa = 'orc_pessoas';
        await client.sendText(numero, '👥 Quantas pessoas:');
        break;

      case 'orc_pessoas':
        estado.pessoas = texto;

        await axios.post(
          'https://script.google.com/macros/s/AKfycbwGTYluBEHEUhL-R8kAOeWEyT-5Jq4jCMeWmknOwEqDifWC-3Tqzm_On2aQI3pFnNnw2w/exec',
          {
            tipo: 'ORCAMENTO',
            telefone: numero,
            dados: [
              estado.saida,
              estado.destino,
              estado.horario,
              estado.pessoas
            ]
          }
        );

        await client.sendText(
          numero,
          '✅ Informações registradas!\nO Lucas irá responder em breve.'
        );
        estado.etapa = 'finalizado';
        break;

      default:
        estado.etapa = 'menu';
        estado.avisoMenuInvalidoEnviado = false;
        await client.sendText(numero, MENU);
        break;
    }
  });
}
