const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_req, res) => res.json({ ok: true, service: 'terreiro-raizes-de-axe' }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server });
const players = new Map();
const dataDir = path.join(__dirname, 'data');
const accountsFile = path.join(dataDir, 'accounts.json');
fs.mkdirSync(dataDir, { recursive: true });
let accounts = {};
try { accounts = JSON.parse(fs.readFileSync(accountsFile, 'utf8')); } catch { accounts = {}; }
const OWNER_HANDLE = (process.env.OWNER_HANDLE || 'erick').replace(/^@/, '').toLowerCase();

function saveAccounts() {
  fs.writeFileSync(accountsFile, JSON.stringify(accounts, null, 2));
}
function send(ws, data) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(data));
}
function broadcast(data, exceptId = null) {
  const payload = JSON.stringify(data);
  for (const [id, player] of players) {
    if (id !== exceptId && player.ws.readyState === player.ws.OPEN) player.ws.send(payload);
  }
}
function safeAppearance(a) {
  if (!a || typeof a !== 'object') return null;
  const colors = ['#8b553b','#f0c7a5','#b97850','#5a3428','#24201d','#5b3825','#c5a15b','#777777','#f4f0df','#111111','#d8e8f4','#7b263a','#4c8059','#d7b45b','#343434','#8b5e3c','#eeeeee','#555b68'];
  const pick = (v, allowed, fallback) => allowed.includes(v) ? v : fallback;
  return {
    skin: pick(a.skin, colors, '#8b553b'),
    hair: pick(a.hair, colors, '#24201d'),
    hairStyle: pick(a.hairStyle, ['short','long','curly','none'], 'short'),
    shirt: pick(a.shirt, colors, '#f4f0df'),
    shoes: pick(a.shoes, colors, '#343434'),
    accessory: pick(a.accessory, ['none','necklace','headband','bracelet'], 'none'),
    avatarStyle: pick(a.avatarStyle, ['classic','slim'], 'classic')
  };
}
function snapshot() {
  return [...players.values()].map(p => ({
    id:p.id, name:p.name, handle:p.handle, role:p.role,
    x:p.x, z:p.z, appearance:p.appearance
  }));
}
function validHandle(h) { return typeof h === 'string' && /^[a-z0-9._]{2,30}$/.test(h); }

wss.on('connection', ws => {
  const id = crypto.randomUUID();
  let joined = false;
  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'login' && !joined) {
      const handle = String(msg.handle || '').toLowerCase();
      if (!validHandle(handle)) return send(ws, {type:'login_error', message:'Esse @ não é válido.'});
      let account = accounts[handle];
      if (!account) {
        const token = crypto.randomBytes(32).toString('hex');
        account = { token, role: handle === OWNER_HANDLE ? 'Pai de Santo' : 'Visitante', appearance: safeAppearance(msg.appearance) };
        accounts[handle] = account;
        saveAccounts();
      } else if (!msg.token || msg.token !== account.token) {
        return send(ws, {type:'login_error', message:'Esse @ já está cadastrado em outro acesso. Use o navegador onde ele foi registrado.'});
      }
      if (account.appearance == null && msg.appearance) {
        account.appearance = safeAppearance(msg.appearance);
        saveAccounts();
      }
      joined = true;
      const player = {
        id, handle, name:'@'+handle, role:account.role || 'Visitante',
        appearance:account.appearance || null, x:0, z:3, ws
      };
      players.set(id, player);
      send(ws, {type:'login_ok', id, handle, role:player.role, token:account.token,
        appearance:player.appearance, players:snapshot()});
      broadcast({type:'system', text:`@${handle} entrou no terreiro.`}, id);
      broadcast({type:'state', players:snapshot()});
      return;
    }
    if (!joined) return;
    const player = players.get(id);
    if (!player) return;

    if (msg.type === 'move') {
      const x = Number(msg.x), z = Number(msg.z);
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      player.x = Math.max(-28, Math.min(28, x));
      player.z = Math.max(-28, Math.min(24, z));
      broadcast({type:'state', players:snapshot()});
    } else if (msg.type === 'appearance') {
      const appearance = safeAppearance(msg.appearance);
      if (!appearance) return;
      player.appearance = appearance;
      accounts[player.handle].appearance = appearance;
      saveAccounts();
      broadcast({type:'state', players:snapshot()});
    } else if (msg.type === 'chat') {
      if (typeof msg.text !== 'string') return;
      const text = msg.text.trim().slice(0,100);
      if (text) broadcast({type:'chat', name:player.name, text});
    } else if (msg.type === 'appoint') {
      if (player.handle !== OWNER_HANDLE) return send(ws, {type:'system', text:'Somente o proprietário pode administrar cargos.'});
      const target = String(msg.handle || '').replace(/^@/, '').toLowerCase();
      const role = String(msg.role || '');
      const allowed = ['Visitante','Iniciante','Filho de Santo','Cambono','Médium','Erê','Ogã','Ekedi','Pai/Mãe Pequena','Pai de Santo','Mãe de Santo'];
      if (!validHandle(target) || !accounts[target] || !allowed.includes(role)) {
        return send(ws, {type:'system', text:'Conta não encontrada ou cargo inválido.'});
      }
      if (target === OWNER_HANDLE) return send(ws, {type:'system', text:'O cargo do proprietário não pode ser alterado.'});
      if (role === 'Pai de Santo' || role === 'Mãe de Santo') {
        for (const [h, acc] of Object.entries(accounts)) {
          if (h !== OWNER_HANDLE && (acc.role === 'Pai de Santo' || acc.role === 'Mãe de Santo')) acc.role = 'Visitante';
        }
      }
      accounts[target].role = role;
      saveAccounts();
      for (const p of players.values()) if (p.handle === target) {
        p.role = role;
        send(p.ws, {type:'role_update', handle:target, role});
      }
      send(ws, {type:'system', text:`Cargo de @${target} atualizado para ${role}.`});
    }
  });
  ws.on('close', () => {
    if (joined) {
      const player = players.get(id);
      players.delete(id);
      if (player) broadcast({type:'system', text:`${player.name} saiu do terreiro.`});
      broadcast({type:'state', players:snapshot()});
    }
  });
});

const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`Terreiro Raízes de Axé rodando na porta ${port}`));
