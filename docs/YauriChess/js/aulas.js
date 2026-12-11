/* ============================================================
   aulas.js — Escola de xadrez: teoria + exercícios do básico ao avançado.
   Tipos de exercício: quiz, casa (clicar casas), lance (achar o lance / mate em N),
   seq (jogar uma abertura), jogar (final contra o Stockfish).
   ============================================================ */
(function () {
  const { Chess } = window.ChessLib;
  const App = window.App;
  const $ = App.$;
  const dormir = (ms) => new Promise(r => setTimeout(r, ms));

  let tab = null, A = null;   // A = aula aberta
  let S = null;               // estado do exercício atual

  const prog = () => App.ler('aulas', { feitos: {} });
  function marcarFeito(id, i) {
    const p = prog(); const l = p.feitos[id] || []; if (!l.includes(i)) l.push(i); p.feitos[id] = l; App.salvar('aulas', p);
    return l.length;
  }
  const todas = () => window.CURSO.niveis.flatMap(n => n.aulas);

  function iniciarUI() {
    tab = new window.Tabuleiro($('tab-aula'), {
      lancesDe: (sq) => {
        if (!S || !S.chess) return [];
        const v = {}; for (const m of S.chess.moves({ square: sq, verbose: true })) v[m.to] = { to: m.to, captura: !!m.captured };
        return Object.values(v);
      },
      podeSelecionar: (sq, tc) => S && S.chess && !S.travado && !S.feito && tc[0] === S.chess.turn() && (!S.cor || tc[0] === S.cor),
      aoMover: tentar,
      aoClicar: (sq) => { if (S && S.ex.t === 'casa') { clicarCasa(sq); return true; } return false; },
    });
    $('au-sair').onclick = mostrarLista;
    $('au-ant').onclick = () => irPasso(A.passo - 1);
    $('au-prox').onclick = () => irPasso(A.passo + 1);
    $('au-dica').onclick = dica;
    $('au-sol').onclick = solucao;
    $('au-reset').onclick = () => carregarEx();
    $('au-desenhar').onclick = (e) => { tab.modoDesenho = !tab.modoDesenho; e.currentTarget.classList.toggle('ativo', tab.modoDesenho); };
  }

  /* ---------- Lista de aulas ---------- */
  function mostrarLista() {
    A = null; S = null;
    $('au-aula').style.display = 'none'; $('au-lista').style.display = '';
    const p = prog(); let tot = 0, fez = 0;
    let html = '';
    window.CURSO.niveis.forEach(n => {
      html += `<h2 class="au-nivel" style="border-color:${n.cor}">${n.nome}</h2><div class="au-grade">`;
      n.aulas.forEach((a) => {
        const f = (p.feitos[a.id] || []).filter(i => i < a.ex.length).length; tot += a.ex.length; fez += f;
        const pct = Math.round(f / a.ex.length * 100);
        html += `<button class="au-card${pct === 100 ? ' completa' : ''}" data-id="${a.id}"><div class="ic">${a.icone}</div><div class="tt">${a.titulo}</div><div class="nx">${a.ex.length} exercícios${pct === 100 ? ' · ✔' : ''}</div><div class="barra"><i style="width:${pct}%;background:${n.cor}"></i></div></button>`;
      });
      html += '</div>';
    });
    $('au-niveis').innerHTML = html;
    $('au-geral').textContent = `Progresso geral: ${fez} de ${tot} exercícios (${Math.round(fez / tot * 100)}%)`;
    $('au-niveis').querySelectorAll('.au-card').forEach(b => b.onclick = () => abrir(b.dataset.id));
  }

  /* ---------- Abrir aula: passos = páginas de teoria + exercícios ---------- */
  function abrir(id) {
    const a = todas().find(x => x.id === id); if (!a) return;
    const feitos = prog().feitos[id] || [];
    A = { a, passo: 0, n: a.teoria.length + a.ex.length };
    $('au-lista').style.display = 'none'; $('au-aula').style.display = '';
    // se já viu a teoria, vai direto para o primeiro exercício não feito
    if (feitos.length) { const i = a.ex.findIndex((_, k) => !feitos.includes(k)); A.passo = a.teoria.length + (i < 0 ? 0 : i); }
    irPasso(A.passo);
  }
  function irPasso(i) {
    if (!A) return;
    if (i < 0) i = 0;
    if (i >= A.n) { concluir(); return; }
    A.passo = i;
    tab.limparSetas(); tab.limparSelo(); tab.destaques = []; tab.fecharPromocao();
    $('au-opcoes').innerHTML = ''; feedback('', '');
    const nt = A.a.teoria.length;
    const feitos = prog().feitos[A.a.id] || [];
    $('au-titulo').textContent = A.a.icone + ' ' + A.a.titulo;
    $('au-barra').style.width = Math.round(i / A.n * 100) + '%';
    $('au-ant').disabled = i === 0;
    if (i < nt) {
      S = null;
      const t = A.a.teoria[i];
      $('au-etapa').textContent = `Teoria ${i + 1} de ${nt}`;
      $('au-texto').innerHTML = `<h3>${t.h}</h3><p>${t.txt}</p>`;
      mostrarFen(t.fen || '8/8/8/8/8/8/8/8 w - - 0 1', 'w');
      if (t.casas) { tab.destaques = t.casas.map(sq => ({ sq, cls: 'dica' })); tab.desenharMarcas(); }
      if (t.setas) tab.desenharSetas(t.setas.map(([de, para]) => ({ de, para })));
      $('au-prox').textContent = i === nt - 1 ? 'Exercícios ▶' : 'Próximo ▶';
      ['au-dica', 'au-sol', 'au-reset'].forEach(k => $(k).style.display = 'none');
      if (window.Som.falar && App.cfg.voz) window.Som.falar(t.h + '. ' + t.txt);
      return;
    }
    const k = i - nt;
    $('au-etapa').textContent = `Exercício ${k + 1} de ${A.a.ex.length}` + (feitos.includes(k) ? ' · ✔ feito' : '');
    $('au-prox').textContent = k === A.a.ex.length - 1 ? 'Concluir ✔' : 'Pular ▶';
    carregarEx();
  }
  // monta a matriz do tabuleiro direto do FEN (funciona até sem reis, para as aulas)
  function matriz(fen) {
    const linhas = fen.split(' ')[0].split('/');
    return linhas.map((l, r) => { const row = []; for (const ch of l) { if (/\d/.test(ch)) { for (let k = 0; k < +ch; k++) row.push(null); } else { const sq = 'abcdefgh'[row.length] + (8 - r); row.push({ square: sq, type: ch.toLowerCase(), color: ch === ch.toUpperCase() ? 'w' : 'b' }); } } return row; });
  }
  function mostrarFen(fen, ori) {
    let xeq = null;
    try { const c = new Chess(fen); if (c.inCheck()) xeq = rei(c, c.turn()); } catch (e) { /* posição de aula sem reis */ }
    tab.definirOrientacao(ori || 'w');
    tab.atualizar({ tab: matriz(fen), ultimo: null, casaXeque: xeq, animar: false });
  }
  function rei(c, cor) { for (const l of c.board()) for (const p of l) if (p && p.type === 'k' && p.color === cor) return p.square; return null; }
  function feedback(txt, cls) { const f = $('au-feedback'); f.innerHTML = txt || '&nbsp;'; f.className = 'feedback ' + (cls || ''); }

  /* ---------- Carregar exercício ---------- */
  function carregarEx() {
    const k = A.passo - A.a.teoria.length, ex = A.a.ex[k];
    S = { ex, k, travado: false, feito: false, erros: 0, dica: 0, geracao: (S ? S.geracao || 0 : 0) + 1 };
    tab.limparSetas(); tab.limparSelo(); tab.destaques = []; feedback('', '');
    $('au-opcoes').innerHTML = '';
    ['au-dica', 'au-sol'].forEach(id => $(id).style.display = ['quiz'].includes(ex.t) ? 'none' : '');
    $('au-reset').style.display = ['jogar', 'seq', 'lance', 'guia'].includes(ex.t) ? '' : 'none';
    $('au-sol').style.display = ['quiz', 'jogar', 'guia'].includes(ex.t) ? 'none' : '';
    if (ex.t === 'guia') $('au-dica').style.display = 'none';
    let txt = ex.p;
    if (ex.t === 'quiz') {
      mostrarFen(ex.fen || '8/8/8/8/8/8/8/8 w - - 0 1', ex.fen && ex.fen.split(' ')[1] === 'b' ? 'b' : 'w');
      const box = $('au-opcoes');
      ex.o.forEach((o, i) => {
        const b = document.createElement('button'); b.className = 'btn au-op'; b.textContent = o;
        b.onclick = () => responderQuiz(i, b); box.appendChild(b);
      });
    } else if (ex.t === 'casa') {
      S.achadas = [];
      mostrarFen(ex.fen, ex.vira ? 'b' : 'w');
      if (ex.marca) { tab.destaques = [{ sq: ex.marca, cls: 'selecionada' }]; tab.desenharMarcas(); }
      if (ex.alvo.length > 1) txt += ` <small>(${ex.alvo.length} casas)</small>`;
    } else if (ex.t === 'lance') {
      S.chess = new Chess(ex.fen); S.no = { ok: ex.ok }; S.resta = ex.mateEm || 0;
      mostrarFen(ex.fen, S.chess.turn());
      txt = `<b>Jogam as ${S.chess.turn() === 'w' ? 'brancas' : 'pretas'}.</b> ` + txt;
    } else if (ex.t === 'seq') {
      S.chess = new Chess(ex.fen); S.i = 0; S.cor = ex.cor;
      mostrarFen(ex.fen, ex.cor);
      txt = `<b>${ex.nome}</b> — ` + txt;
      if (ex.cor !== 'w') jogarDaLinha();
    } else if (ex.t === 'guia') {
      S.chess = new Chess(ex.fen); S.i = 0; S.cor = ex.cor; S.log = [];
      mostrarFen(ex.fen, ex.cor);
      txt = `<b>${ex.nome}</b> — ` + txt + ` <small>(você joga de ${ex.cor === 'w' ? 'brancas' : 'pretas'})</small><div id="au-guia" class="au-guia"></div>`;
    } else if (ex.t === 'jogar') {
      S.chess = new Chess(ex.fen); S.cor = S.chess.turn(); S.lances = 0;
      mostrarFen(ex.fen, S.cor);
      if (ex.meta === 'empate') { S.cor = S.chess.turn() === 'w' ? 'b' : 'w'; tab.definirOrientacao(S.cor); jogarMotor(); }
      txt += ` <small id="au-cont"></small>`;
    }
    $('au-texto').innerHTML = `<p>${txt}</p>`;
    if (ex.t === 'jogar') contador();
    if (ex.t === 'guia') proximoGuia();
  }

  /* ---------- guia (abertura explicada lance por lance) ---------- */
  const NOMEPT = { p: 'peão', n: 'cavalo', b: 'bispo', r: 'torre', q: 'dama', k: 'rei' };
  const sanPt = (san) => san.replace(/[KQRN]/g, ch => ({ K: 'R', Q: 'D', R: 'T', N: 'C' })[ch]);
  function descLance(u) {
    const m = S.chess.moves({ verbose: true }).find(x => x.from + x.to + (x.promotion || '') === u || x.from + x.to === u.slice(0, 4));
    if (!m) return { san: u, txt: u };
    let t;
    if (m.flags.includes('k')) t = 'roque pequeno';
    else if (m.flags.includes('q')) t = 'roque grande';
    else t = `${NOMEPT[m.piece]} ${m.captured ? 'captura em' : 'vai para'} ${m.to}`;
    const san = m.san.startsWith('O-O') ? m.san : sanPt(m.san);
    return { san, txt: t };
  }
  function mostrarGuia() {
    const el = $('au-guia'); if (!el) return;
    el.innerHTML = S.log.slice(-2).map(l => `<div class="${l.cls}">${l.html}</div>`).join('');
  }
  function proximoGuia() {
    const ex = S.ex;
    if (S.i >= ex.linha.length) { mostrarGuia(); return acertou(ex.fim); }
    const u = ex.linha[S.i], d = descLance(u), c = ex.coment[S.i] || '';
    if (S.chess.turn() === S.cor) {
      S.log.push({ cls: 'eu', html: `👉 <b>Sua vez: ${d.san}</b> <small>(${d.txt})</small><br>${c}` });
      mostrarGuia();
      tab.desenharSetas([{ de: u.slice(0, 2), para: u.slice(2, 4) }]);
      if (App.cfg.voz && window.Som.falar) window.Som.falar(c);
      S.travado = false;
    } else {
      S.travado = true; const g = S.geracao;
      setTimeout(() => {
        if (!S || S.geracao !== g) return;
        const dd = descLance(u);
        const m = S.chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
        som(m); redesenhar(m);
        S.log.push({ cls: 'ele', html: `♟ <b>${S.cor === 'w' ? 'Pretas' : 'Brancas'}: ${dd.san}</b> <small>(${dd.txt})</small><br>${c}` });
        S.i++; proximoGuia();
      }, S.i === 0 ? 500 : 1100);
    }
  }
  function passoGuia(uci, fen0) {
    const certo = S.ex.linha[S.i];
    if (uci !== certo && uci.slice(0, 4) !== certo.slice(0, 4)) {
      desfazer(fen0, 'Siga a seta 😉 — esse é o lance da abertura.');
      const g = S.geracao; setTimeout(() => { if (S && S.geracao === g) tab.desenharSetas([{ de: certo.slice(0, 2), para: certo.slice(2, 4) }]); }, 850);
      return;
    }
    feedback('Isso!', 'ok');
    S.i++; proximoGuia();
  }

  function acertou(msgTxt) {
    if (S.feito) return;
    S.feito = true; S.travado = true;
    const n = marcarFeito(A.a.id, S.k);
    feedback('✓ ' + (msgTxt || 'Correto! Muito bem!'), 'ok');
    window.Som.xeque();
    if (window.Yauri && S.erros === 0) Yauri.ganhar(2, 5, 'exercício de xadrez');
    if (n === A.a.ex.length && window.Yauri) { Yauri.evento('xadrez_aula'); Yauri.ganhar(20, 40, 'aula ' + A.a.titulo); }
    $('au-prox').textContent = S.k === A.a.ex.length - 1 ? 'Concluir ✔' : 'Próximo ▶';
    $('au-etapa').textContent = `Exercício ${S.k + 1} de ${A.a.ex.length} · ✔ feito`;
  }
  function errou(txt) { S.erros++; feedback('✗ ' + (txt || 'Não é esse. Tente de novo!'), 'ruim'); window.Som.erro(); }

  /* ---------- quiz ---------- */
  function responderQuiz(i, b) {
    if (S.feito) return;
    if (i === S.ex.c) {
      b.classList.add('certo'); acertou(S.ex.e);
      $('au-opcoes').querySelectorAll('button').forEach(x => x.disabled = true);
    } else { b.classList.add('errado'); b.disabled = true; errou(S.ex.e && S.erros >= 1 ? 'Ainda não. Pense de novo!' : 'Ainda não. Tente outra!'); }
  }

  /* ---------- casa ---------- */
  function clicarCasa(sq) {
    if (S.feito) return;
    const ex = S.ex;
    if (S.achadas.includes(sq)) return;
    if (ex.alvo.includes(sq)) {
      S.achadas.push(sq); window.Som.mover();
      tab.destaques = (ex.marca ? [{ sq: ex.marca, cls: 'selecionada' }] : []).concat(S.achadas.map(s => ({ sq: s, cls: 'acerto' })));
      tab.desenharMarcas();
      if (S.achadas.length === ex.alvo.length) acertou(); else feedback(`Boa! Faltam ${ex.alvo.length - S.achadas.length}.`, 'ok');
    } else {
      errou(`${sq} não é uma das casas.`);
      tab.destaques.push({ sq, cls: 'errada' }); tab.desenharMarcas();
      const g = S.geracao;
      setTimeout(() => { if (!S || S.geracao !== g) return; tab.destaques = tab.destaques.filter(d => !(d.sq === sq && d.cls === 'errada')); tab.desenharMarcas(); }, 600);
    }
  }

  /* ---------- lances ---------- */
  function tentar(de, para) {
    if (!S || !S.chess || S.travado || S.feito) return;
    const cand = S.chess.moves({ square: de, verbose: true }).filter(m => m.to === para);
    if (!cand.length) return;
    if (cand[0].promotion) {
      S.travado = true;
      tab.mostrarPromocao(S.chess.turn(), para, (p) => { S.travado = false; aplicar(de, para, p); }, () => { S.travado = false; redesenhar(null); });
      return;
    }
    aplicar(de, para);
  }
  function redesenhar(m, animar) {
    tab.atualizar({ tab: S.chess.board(), ultimo: m ? { from: m.from, to: m.to } : null, casaXeque: S.chess.inCheck() ? rei(S.chess, S.chess.turn()) : null, animar: animar !== false });
  }
  function som(m) { if (m.san.includes('+') || m.san.includes('#')) window.Som.xeque(); else if (m.captured) window.Som.capturar(); else if (m.promotion) window.Som.promover(); else window.Som.mover(); }
  function desfazer(fen0, txt) {
    S.travado = true; errou(txt);
    const g = S.geracao;
    setTimeout(() => { if (!S || S.geracao !== g) return; S.chess.load(fen0); redesenhar(null); S.travado = false; }, 800);
  }
  async function aplicar(de, para, promo) {
    const uci = de + para + (promo || '');
    const fen0 = S.chess.fen(); const ex = S.ex, g = S.geracao;
    let m; try { m = S.chess.move({ from: de, to: para, promotion: promo }); } catch (e) { return; }
    som(m); tab.limparSetas(); tab.destaques = []; redesenhar(m);
    if (ex.t === 'seq') return passoSeq(uci, fen0);
    if (ex.t === 'guia') return passoGuia(uci, fen0);
    if (ex.t === 'jogar') return passoJogar(m);
    // lance / mate em N
    if (S.chess.isCheckmate()) return acertou('Xeque-mate! ♚');
    const no = S.no;
    let filho;
    if (no.ok === 'mate') filho = undefined;
    else if (no.ok && Object.prototype.hasOwnProperty.call(no.ok, uci)) filho = no.ok[uci];
    if (filho === null) return acertou();
    if (filho === undefined) {
      // não está na lista: o motor confere se também dá mate no mesmo número de lances
      if (S.resta > 1) {
        S.travado = true; feedback('Conferindo…', '');
        const an = await App.analisador.avaliar(S.chess.fen()).catch(() => null);
        if (!S || S.geracao !== g) return;
        const l = an && an.linhas[0];
        if (l && l.mate != null && l.mate < 0 && -l.mate <= S.resta - 1 && l.mov) { S.resta--; feedback('Boa! Continue…', 'ok'); return responder(l.mov, { motor: true }); }
        S.travado = false;
      }
      return desfazer(fen0);
    }
    S.resta = Math.max(0, S.resta - 1);
    feedback('Boa! Continue…', 'ok');
    responder(filho.r, filho);
  }
  async function responder(uciResp, filho) {
    S.travado = true; const g = S.geracao;
    await dormir(600);
    if (!S || S.geracao !== g) return;
    const r = S.chess.move({ from: uciResp.slice(0, 2), to: uciResp.slice(2, 4), promotion: uciResp[4] });
    som(r); redesenhar(r);
    S.no = filho.motor ? { ok: {} } : { ok: filho.ok };
    S.travado = false;
  }

  /* ---------- seq (aberturas) ---------- */
  function passoSeq(uci, fen0) {
    const certo = S.ex.linha[S.i];
    if (uci !== certo && uci.slice(0, 4) !== certo.slice(0, 4)) {
      const txt = S.erros >= 1 ? 'Não é o lance da linha. Veja a seta!' : 'Não é o lance da linha. Tente de novo!';
      desfazer(fen0, txt);
      if (S.erros >= 1) { const g = S.geracao; setTimeout(() => { if (S && S.geracao === g) tab.desenharSetas([{ de: certo.slice(0, 2), para: certo.slice(2, 4) }]); }, 850); }
      return;
    }
    S.i++;
    feedback('Isso! ' + (S.i < S.ex.linha.length ? 'Continue…' : ''), 'ok');
    if (S.i >= S.ex.linha.length) return acertou(S.ex.fim);
    jogarDaLinha();
  }
  async function jogarDaLinha() {
    S.travado = true; const g = S.geracao;
    await dormir(500);
    if (!S || S.geracao !== g) return;
    const u = S.ex.linha[S.i];
    const m = S.chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    som(m); redesenhar(m); S.i++;
    if (S.i >= S.ex.linha.length) return acertou(S.ex.fim);
    S.travado = false;
  }

  /* ---------- jogar (finais contra o motor) ---------- */
  function contador() { const el = $('au-cont'); if (el && S) el.textContent = `(lances: ${S.lances}/${S.ex.limite})`; }
  function temPeca(cor, tipo) { return S.chess.board().some(l => l.some(p => p && p.color === cor && p.type === tipo)); }
  function contaPecas(cor) { return S.chess.board().reduce((n, l) => n + l.filter(p => p && p.color === cor && p.type !== 'k').length, 0); }
  function passoJogar(m) {
    const ex = S.ex, c = S.chess;
    S.lances++; contador();
    if (c.isCheckmate()) return ex.meta === 'mate' || ex.meta === 'promover' ? acertou('Xeque-mate! Técnica perfeita.') : acertou();
    if (c.isDraw() || c.isStalemate()) {
      if (ex.meta === 'empate') return acertou('Empate garantido!');
      return falhou(c.isStalemate() ? 'Afogamento! Era empate. Deixe uma casa livre para o rei antes do mate.' : 'A partida empatou.');
    }
    if (ex.meta === 'promover' && m.promotion) { S.promoveu = true; }
    if (ex.meta === 'empate' && S.lances >= ex.limite) return acertou(`Você segurou ${ex.limite} lances. Empate!`);
    if (ex.meta !== 'empate' && S.lances >= ex.limite && !(ex.meta === 'promover' && S.promoveu)) return falhou(`Acabaram os ${ex.limite} lances. Tente de novo!`);
    jogarMotor();
  }
  async function jogarMotor() {
    S.travado = true; const g = S.geracao, ex = S.ex;
    if (!App.motorPronto) await App.motorBot.iniciar().catch(() => {});
    let uci = null;
    try { const r = await App.motorBot.analisar(S.chess.fen(), { tempoMs: 500 }); uci = r.melhor; } catch (e) { /* ok */ }
    if (!S || S.geracao !== g) return;
    await dormir(250);
    if (!S || S.geracao !== g) return;
    if (!uci) { const ms = S.chess.moves({ verbose: true }); if (!ms.length) return; uci = ms[0].from + ms[0].to + (ms[0].promotion || ''); }
    const m = S.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    som(m); redesenhar(m);
    const c = S.chess, eu = S.cor;
    if (c.isCheckmate()) return falhou('Você levou mate!');
    if (ex.meta === 'empate') {
      if (m.promotion) return falhou('O peão promoveu. Tente de novo!');
      if (c.isDraw()) return acertou('Empate garantido!');
    } else if (c.isDraw()) return falhou('A partida empatou.');
    if (ex.meta === 'promover' && S.promoveu) {
      if (temPeca(eu, 'q') || temPeca(eu, 'r')) return acertou('Promoveu e a peça nova está segura!');
      return falhou('Promoveu, mas perdeu a peça nova. Tente de novo!');
    }
    if (ex.meta === 'mate' && contaPecas(eu) === 0) return falhou('Você perdeu suas peças. Tente de novo!');
    S.travado = false;
  }
  function falhou(txt) { S.travado = true; errou(txt + ' (clique em ↻ Recomeçar)'); }

  /* ---------- dica e solução ---------- */
  function primeiroCerto() {
    const ex = S.ex;
    if (ex.t === 'seq' || ex.t === 'guia') return ex.linha[S.i];
    if (ex.t === 'lance') {
      if (S.no.ok && S.no.ok !== 'mate' && Object.keys(S.no.ok).length) return Object.keys(S.no.ok)[0];
      for (const m of S.chess.moves({ verbose: true })) { const c = new Chess(S.chess.fen()); c.move(m.san); if (c.isCheckmate()) return m.from + m.to + (m.promotion || ''); }
    }
    return null;
  }
  async function dica() {
    if (!S || S.feito) return;
    const ex = S.ex;
    if (ex.t === 'casa') { const f = ex.alvo.find(s => !S.achadas.includes(s)); tab.destaques.push({ sq: f, cls: 'dica' }); tab.desenharMarcas(); feedback('💡 Uma das casas está marcada.', ''); return; }
    if (ex.t === 'jogar') {
      feedback('Pensando…', '');
      const an = await App.analisador.avaliar(S.chess.fen()).catch(() => null);
      const u = an && an.linhas[0] && an.linhas[0].mov; if (!u || !S) return;
      tab.desenharSetas([{ de: u.slice(0, 2), para: u.slice(2, 4) }]); feedback('💡 O computador jogaria a seta.', ''); return;
    }
    const u = primeiroCerto(); if (!u) return;
    S.dica++;
    if (S.dica === 1) { tab.destaques = [{ sq: u.slice(0, 2), cls: 'dica' }]; tab.desenharMarcas(); feedback('💡 Mexa a peça marcada.', ''); }
    else { tab.desenharSetas([{ de: u.slice(0, 2), para: u.slice(2, 4) }]); feedback('💡 Siga a seta.', ''); }
  }
  function solucao() {
    if (!S || S.feito) return;
    if (S.ex.t === 'casa') { tab.destaques = S.ex.alvo.map(s => ({ sq: s, cls: 'dica' })); tab.desenharMarcas(); feedback('Estas são as casas. Clique nelas!', ''); return; }
    const u = primeiroCerto(); if (!u) return;
    S.erros++;
    tab.desenharSetas([{ de: u.slice(0, 2), para: u.slice(2, 4) }]);
    feedback('Solução: ' + window.Coach.sanDe(S.chess.fen(), u), '');
  }

  function concluir() {
    const f = (prog().feitos[A.a.id] || []).length;
    const lista = todas(); const i = lista.findIndex(x => x.id === A.a.id);
    feedback(f >= A.a.ex.length ? '🏆 Aula concluída!' : `Você fez ${f} de ${A.a.ex.length}. Volte para completar!`, 'ok');
    if (f >= A.a.ex.length && lista[i + 1]) { abrir(lista[i + 1].id); return; }
    mostrarLista();
  }

  function entrar() { if (!A) mostrarLista(); }
  window.Aulas = { iniciarUI, entrar, mostrarLista, _d: () => ({ S, A, tab }), _mover: (de, para, p) => aplicar(de, para, p), _casa: (sq) => clicarCasa(sq), _ir: irPasso, _abrir: abrir };
})();
