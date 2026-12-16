/* ============================================================
   importar.js — revisar partidas de fora: chess.com, Lichess, link ou PGN colado.
   Usa as APIs públicas (precisa de internet só para buscar; a análise é offline).
   ============================================================ */
(function () {
  const { Chess } = window.ChessLib;
  const App = window.App;
  const $ = App.$;
  let aba = 'chesscom';

  /* ---------- ler um PGN com cabeçalho ---------- */
  function lerInfo(txt) {
    const c = new Chess();
    c.loadPgn(String(txt).trim(), { strict: false });
    const h = c.getHeaders();
    if (h.FEN || (h.SetUp === '1')) throw new Error('posicao');
    if (h.Variant && !/standard|chess|padrão/i.test(h.Variant)) throw new Error('variante');
    const ucis = c.history({ verbose: true }).map(m => m.from + m.to + (m.promotion || ''));
    const d = (h.UTCDate || h.Date || '').replace(/\./g, '-');
    return { ucis, w: h.White && h.White !== '?' ? h.White : 'Brancas', b: h.Black && h.Black !== '?' ? h.Black : 'Pretas', res: h.Result || '*', data: /^\d{4}-\d\d-\d\d$/.test(d) ? Date.parse(d + 'T12:00:00') : Date.now(),
      wElo: h.WhiteElo, bElo: h.BlackElo, motivo: h.Termination || '', site: h.Site || '' };
  }
  function abrirInfo(info, origem, usuario) {
    if (!info.ucis.length) { aviso('❌ Essa partida não tem lances.'); return; }
    const u = (usuario || '').toLowerCase();
    let cor = null;
    if (u) { if (info.w.toLowerCase() === u) cor = 'w'; else if (info.b.toLowerCase() === u) cor = 'b'; }
    if (!cor) cor = $('im-cor').value === 'w' ? 'w' : $('im-cor').value === 'b' ? 'b' : null;
    const nome = (n, e) => n + (e ? ` (${e})` : '');
    const venc = info.res === '1-0' ? 'w' : info.res === '0-1' ? 'b' : null;
    App.fechar('m-importar');
    window.Revisao.abrir({
      id: Date.now(), data: info.data, modo: cor ? 'externa' : 'local', botId: null, corUsuario: cor || 'w', importada: true, origem,
      nomes: { w: nome(info.w, info.wElo), b: nome(info.b, info.bElo) },
      resultado: { vencedor: venc, motivo: (origem ? origem + ' · ' : '') + (info.motivo || (info.res === '1/2-1/2' ? 'Empate' : 'Partida importada')) },
      jogadas: info.ucis.map(x => ({ uci: x })),
    });
  }
  function aviso(t, cls) { const el = $('im-aviso'); el.innerHTML = t; el.className = 'feedback ' + (cls || ''); }
  function erroRede(e) {
    if (e && e.message === '404') return '❌ Usuário não encontrado. Confira o nome (sem @).';
    return '❌ Não consegui buscar. Precisa de <b>internet</b> para baixar as partidas (a análise depois é offline). Se estiver sem internet, copie o PGN no site e use a aba "Colar PGN".';
  }
  async function pegar(url, op) {
    const r = await fetch(url, op);
    if (r.status === 404) throw new Error('404');
    if (!r.ok) throw new Error('http ' + r.status);
    return r;
  }

  /* ---------- lista de partidas ---------- */
  function listar(jogos, origem, usuario) {
    const box = $('im-lista');
    if (!jogos.length) { box.innerHTML = ''; aviso('Nenhuma partida de xadrez normal encontrada.'); return; }
    aviso(`${jogos.length} partidas encontradas. Clique em uma para revisar.`, 'ok');
    box.innerHTML = '';
    const u = usuario.toLowerCase();
    jogos.forEach(g => {
      const eu = g.w.toLowerCase() === u ? 'w' : 'b';
      const ganhou = (g.res === '1-0' && eu === 'w') || (g.res === '0-1' && eu === 'b');
      const emp = g.res === '1/2-1/2';
      const ic = emp ? '🤝' : ganhou ? '✅' : '❌';
      const adv = eu === 'w' ? g.b : g.w;
      const el = document.createElement('button'); el.className = 'im-item';
      el.innerHTML = `<span class="ic">${ic}</span><span class="tx"><b>vs ${adv}</b> ${g.advElo ? '(' + g.advElo + ')' : ''}<small>${eu === 'w' ? '⬜ de brancas' : '⬛ de pretas'} · ${g.ritmo || ''} · ${new Date(g.data).toLocaleDateString('pt-BR')}</small></span><span class="vai">📊</span>`;
      el.onclick = () => { try { const info = lerInfo(g.pgn); abrirInfo(info, origem, usuario); } catch (e) { aviso('❌ Não consegui ler essa partida (pode ser de variante ou começar de posição especial).'); } };
      box.appendChild(el);
    });
  }

  async function buscarChessCom() {
    const u = $('im-user').value.trim().replace(/^@/, '');
    if (!u) return aviso('Digite seu usuário do chess.com.');
    App.salvar('import_chesscom', u);
    aviso('Buscando partidas no chess.com…'); $('im-lista').innerHTML = '';
    try {
      const arq = await (await pegar(`https://api.chess.com/pub/player/${encodeURIComponent(u.toLowerCase())}/games/archives`)).json();
      const meses = (arq.archives || []).slice(-3).reverse();
      let jogos = [];
      for (const m of meses) {
        const d = await (await pegar(m)).json();
        jogos = jogos.concat((d.games || []).filter(g => g.rules === 'chess' && g.pgn));
        if (jogos.length >= 30) break;
      }
      jogos.sort((a, b) => b.end_time - a.end_time);
      const RIT = { bullet: '⚡ bullet', blitz: '🔥 blitz', rapid: '⏱ rápida', daily: '📅 diária' };
      listar(jogos.slice(0, 30).map(g => {
        const res = (g.pgn.match(/\[Result "([^"]+)"\]/) || [])[1] || '*';
        const eu = g.white.username.toLowerCase() === u.toLowerCase() ? 'w' : 'b';
        return { pgn: g.pgn, w: g.white.username, b: g.black.username, res, data: g.end_time * 1000, ritmo: RIT[g.time_class] || g.time_class, advElo: eu === 'w' ? g.black.rating : g.white.rating };
      }), 'chess.com', u);
    } catch (e) { aviso(erroRede(e)); }
  }

  async function buscarLichess() {
    const u = $('im-user').value.trim().replace(/^@/, '');
    if (!u) return aviso('Digite seu usuário do Lichess.');
    App.salvar('import_lichess', u);
    aviso('Buscando partidas no Lichess…'); $('im-lista').innerHTML = '';
    try {
      const r = await pegar(`https://lichess.org/api/games/user/${encodeURIComponent(u)}?max=30&pgnInJson=true&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence`, { headers: { Accept: 'application/x-ndjson' } });
      const txt = await r.text();
      const jogos = txt.split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(g => g.variant === 'standard' && g.pgn);
      const RIT = { ultraBullet: '⚡ ultrabullet', bullet: '⚡ bullet', blitz: '🔥 blitz', rapid: '⏱ rápida', classical: '🐢 clássica', correspondence: '📅 correspondência' };
      listar(jogos.map(g => {
        const nw = (g.players.white.user && g.players.white.user.name) || 'Anônimo', nb = (g.players.black.user && g.players.black.user.name) || 'Anônimo';
        const res = g.winner === 'white' ? '1-0' : g.winner === 'black' ? '0-1' : '1/2-1/2';
        const eu = nw.toLowerCase() === u.toLowerCase() ? 'w' : 'b';
        return { pgn: g.pgn, w: nw, b: nb, res, data: g.createdAt, ritmo: RIT[g.speed] || g.speed, advElo: eu === 'w' ? g.players.black.rating : g.players.white.rating };
      }), 'Lichess', u);
    } catch (e) { aviso(erroRede(e)); }
  }

  async function importarTexto() {
    const t = $('im-pgn').value.trim();
    if (!t) return aviso('Cole o PGN ou o link da partida.');
    // link do Lichess: baixa o PGN
    const li = t.match(/lichess\.org\/([a-zA-Z0-9]{8})/);
    if (li && !t.includes('[')) {
      aviso('Baixando a partida do Lichess…');
      try { const pgn = await (await pegar(`https://lichess.org/game/export/${li[1]}?clocks=false&evals=false`)).text(); return abrirInfo(lerInfo(pgn), 'Lichess'); }
      catch (e) { return aviso(erroRede(e)); }
    }
    if (/chess\.com\/(game|live|daily|analysis)/.test(t) && !t.includes('[')) {
      return aviso('O chess.com não deixa baixar partida pelo link. Use a aba <b>chess.com</b> com seu usuário, ou no site abra a partida → <b>Compartilhar</b> → <b>PGN</b> → copie e cole aqui.');
    }
    try { abrirInfo(lerInfo(t), 'PGN'); }
    catch (e) { aviso(e.message === 'posicao' ? '❌ Essa partida começa de uma posição especial; por enquanto só dá para revisar partidas normais.' : e.message === 'variante' ? '❌ Partidas de variantes (Chess960 etc.) ainda não são suportadas.' : '❌ Não consegui ler esse PGN. Confira se copiou a partida inteira.'); }
  }

  function mudarAba(a) {
    aba = a;
    document.querySelectorAll('#im-abas button').forEach(b => b.classList.toggle('sel', b.dataset.v === a));
    const site = a === 'chesscom' || a === 'lichess';
    $('im-site').style.display = site ? '' : 'none';
    $('im-colar').style.display = site ? 'none' : '';
    $('im-lista').innerHTML = ''; aviso('&nbsp;');
    if (site) {
      $('im-user').value = App.ler(a === 'chesscom' ? 'import_chesscom' : 'import_lichess', '');
      $('im-user').placeholder = a === 'chesscom' ? 'seu usuário do chess.com' : 'seu usuário do Lichess';
      setTimeout(() => $('im-user').focus(), 50);
    }
  }
  function abrir() { App.abrir('m-importar'); mudarAba(aba); }

  function iniciar() {
    document.querySelectorAll('#im-abas button').forEach(b => b.onclick = () => mudarAba(b.dataset.v));
    $('im-buscar').onclick = () => (aba === 'chesscom' ? buscarChessCom() : buscarLichess());
    $('im-user').addEventListener('keydown', e => { if (e.key === 'Enter') $('im-buscar').click(); });
    $('im-ok').onclick = importarTexto;
    $('im-fechar').onclick = () => App.fechar('m-importar');
    $('btn-importar').onclick = abrir;
  }
  window.Importar = { iniciar, abrir, lerInfo };
})();
