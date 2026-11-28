/* som.js — sons gostosinhos gerados pelo navegador (WebAudio) + voz do treinador (speechSynthesis). Sem arquivos de áudio. */
window.Som = (function () {
  let ctx = null, mestre = null;
  let ativo = true, vozAtiva = true;
  function pegar() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        mestre = ctx.createGain(); mestre.gain.value = 0.9;
        const comp = ctx.createDynamicsCompressor();
        mestre.connect(comp); comp.connect(ctx.destination);
      } catch (e) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  // nota com ataque suave e decaimento (sino/madeira)
  function nota(freq, dur, vol, tipo, atraso, glide) {
    const c = pegar(); if (!c || !ativo) return;
    const t0 = c.currentTime + (atraso || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = tipo || 'sine'; o.frequency.setValueAtTime(freq, t0);
    if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * glide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(mestre); o.start(t0); o.stop(t0 + dur + 0.03);
  }
  // sino: fundamental + harmônico
  function sino(freq, dur, vol, atraso) { nota(freq, dur, vol, 'sine', atraso); nota(freq * 2.01, dur * 0.6, vol * 0.35, 'sine', atraso); }
  // "tóc" de madeira: ruído filtrado em banda + corpo grave
  function toc(vol, freqFiltro, dur, atraso) {
    const c = pegar(); if (!c || !ativo) return;
    const t0 = c.currentTime + (atraso || 0), n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = freqFiltro; f.Q.value = 1.4; g.gain.value = vol;
    s.buffer = buf; s.connect(f); f.connect(g); g.connect(mestre); s.start(t0);
  }
  const som = {
    ligar(v) { ativo = !!v; },
    mover() { toc(1.1, 900, 0.07); nota(170, 0.09, 0.45, 'sine', 0, 0.6); },
    capturar() { toc(1.6, 700, 0.12); nota(130, 0.16, 0.6, 'triangle', 0, 0.5); toc(0.8, 1800, 0.06, 0.03); },
    roque() { toc(1.1, 900, 0.07); nota(170, 0.09, 0.4, 'sine', 0, 0.6); toc(1.1, 1000, 0.07, 0.12); nota(200, 0.09, 0.4, 'sine', 0.12, 0.6); },
    xeque() { toc(1.2, 800, 0.08); sino(784, 0.35, 0.28, 0.04); sino(659, 0.45, 0.22, 0.14); },
    promover() { toc(1.1, 900, 0.07); [523, 659, 784, 1047].forEach((f, i) => sino(f, 0.35, 0.22, 0.05 + i * 0.07)); },
    erro() { nota(180, 0.18, 0.3, 'square', 0, 0.7); nota(140, 0.22, 0.3, 'square', 0.1, 0.7); },
    notificar() { sino(988, 0.25, 0.2); sino(1319, 0.35, 0.18, 0.09); },
    inicio() { [392, 523, 659].forEach((f, i) => sino(f, 0.4, 0.22, i * 0.09)); },
    vitoria() { [523, 659, 784, 1047, 1319].forEach((f, i) => sino(f, 0.5, 0.24, i * 0.11)); },
    derrota() { [392, 349, 311, 262].forEach((f, i) => nota(f, 0.45, 0.28, 'triangle', i * 0.18, 0.97)); },
    fim() { som.notificar(); },
    acordar() { pegar(); },

    /* ---------- voz do treinador ---------- */
    ligarVoz(v) { vozAtiva = !!v; if (!vozAtiva) som.calar(); },
    vozOk() { return 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'; },
    calar() { try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { /* ok */ } },
    vozes() { try { return window.speechSynthesis.getVoices().filter(x => /^pt/i.test(x.lang)); } catch (e) { return []; } },
    melhorVoz() {
      const vs = som.vozes(); if (!vs.length) return null;
      if (som.vozEscolhida) { const e = vs.find(x => x.name === som.vozEscolhida); if (e) return e; }
      const pont = x => (/natural|neural|online/i.test(x.name) ? 100 : 0) + (/pt-BR/i.test(x.lang) ? 20 : 0) + (/francisca|antonio|thalita|google|luciana|felipe/i.test(x.name) ? 10 : 0) + (/microsoft maria|desktop/i.test(x.name) ? -10 : 0);
      return vs.slice().sort((a, b) => pont(b) - pont(a))[0];
    },
    vozEscolhida: '',
    falar(html) {
      if (!vozAtiva || !som.vozOk()) return;
      let t = String(html).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&[a-z]+;/g, ' ');
      t = t.replace(/[♟♞♝♜♛♚⚡💡✔✖!?‼⁉★☆▶◀]+/g, m => /[!?]/.test(m) ? m : ' ').replace(/\s+/g, ' ').trim();
      if (!t) return;
      try {
        const ss = window.speechSynthesis; ss.cancel();
        const u = new SpeechSynthesisUtterance(t.slice(0, 400));
        u.lang = 'pt-BR'; u.rate = 1.05; u.pitch = 1;
        const v = som.melhorVoz();
        if (v) u.voice = v;
        ss.speak(u);
      } catch (e) { /* ok */ }
    },
  };
  return som;
})();
