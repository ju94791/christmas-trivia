/*  Holiday Trivia Showdown — game engine
    Shared by server.js (Node) and index.html (local demo mode).
    Holds the questions, answer key, slide order, scoring and ranking rules. */
(function (root, factory) {
  var E = factory();
  if (typeof module === 'object' && module.exports) module.exports = E;
  else root.TriviaEngine = E;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_PLAYERS = 13;
  var LOCAL_HOST_PIN = '2026'; // used only in local demo mode (server uses HOST_PIN env var)

  var QUESTIONS = [
    { q: 'In “Home Alone,” where is the McCallister family flying when they leave Kevin behind?',
      c: ['London', 'Paris', 'Rome', 'New York'], a: 'B', why: 'The family is headed to Paris for Christmas.' },
    { q: 'In “Elf,” what is the first rule of the Code of Elves?',
      c: ['Sing loud for all to hear', 'Treat every day like Christmas', 'Make toys before breakfast', 'Never eat yellow snow'], a: 'B', why: 'Treat every day like Christmas!' },
    { q: 'Which Christmas song begins with “Sleigh bells ring, are you listening”?',
      c: ['Let It Snow!', 'Winter Wonderland', 'Silver Bells', 'Jingle Bell Rock'], a: 'B', why: 'Those are the opening words of “Winter Wonderland.”' },
    { q: 'Which country is widely credited with popularizing the Christmas tree tradition?',
      c: ['Germany', 'Canada', 'Italy', 'Australia'], a: 'A', why: 'The modern decorated Christmas tree tradition is strongly associated with Germany.' },
    { q: 'What is the name of the little girl who befriends the Grinch?',
      c: ['Lucy Lou Who', 'Cindy Lou Who', 'Molly Lou Who', 'Betty Lou Who'], a: 'B', why: 'Cindy Lou Who sees the good in the Grinch.' },
    { q: 'In “The Polar Express,” what is the first gift of Christmas?',
      c: ['A golden ticket', 'A silver bell', 'A toy train', 'A snow globe'], a: 'B', why: 'The boy receives a silver bell from Santa’s sleigh.' },
    { q: 'Who originally released “All I Want for Christmas Is You” in 1994?',
      c: ['Whitney Houston', 'Mariah Carey', 'Céline Dion', 'Toni Braxton'], a: 'B', why: 'Mariah Carey released the holiday hit in 1994.' },
    { q: 'In “A Christmas Story,” what gift does Ralphie desperately want?',
      c: ['A bicycle', 'A BB gun', 'A sled', 'A model train'], a: 'B', why: 'A Red Ryder BB gun, despite the warnings!' },
    { q: 'Brain teaser: You have 6 ornaments and hang all but 2. How many are NOT hung?',
      c: ['2', '4', '6', '0'], a: 'A', why: '“All but 2” means 2 remain unhung.' },
    { q: 'In “The Santa Clause,” what causes Scott Calvin to become Santa?',
      c: ['He puts on Santa’s suit', 'He finds a magic key', 'He reads a secret letter', 'He rings a silver bell'], a: 'A', why: 'Putting on the suit activates the Santa Clause.' },
    { q: 'In “National Lampoon’s Christmas Vacation,” what does Clark receive instead of his expected bonus?',
      c: ['A fruit basket', 'A jelly-of-the-month club membership', 'A holiday ham', 'A gift certificate'], a: 'B', why: 'A jelly-of-the-month club membership.' },
    { q: 'Who first recorded the holiday hit “Jingle Bell Rock” in 1957?',
      c: ['Bobby Helms', 'Bing Crosby', 'Elvis Presley', 'Dean Martin'], a: 'A', why: 'Bobby Helms recorded the hit in 1957.' },
    { q: 'In “The Holiday,” which two countries do the main characters swap homes between?',
      c: ['US and France', 'US and England', 'Canada and England', 'Ireland and US'], a: 'B', why: 'Amanda and Iris exchange homes between the US and England.' },
    { q: 'Which song includes the line “Later we’ll have some pumpkin pie and we’ll do some caroling”?',
      c: ['Rockin’ Around the Christmas Tree', 'Jingle Bell Rock', 'Silver Bells', 'Feliz Navidad'], a: 'A', why: 'That line is from “Rockin’ Around the Christmas Tree.”' },
    { q: 'In “How the Grinch Stole Christmas,” what is the name of the town below Mount Crumpit?',
      c: ['Whoville', 'Snowville', 'Christmastown', 'Hollyville'], a: 'A', why: 'The Whos live in Whoville.' }
  ];

  var TIEBREAK = {
    q: 'How many total gifts are given in the entire song “The Twelve Days of Christmas”?',
    a: 364, why: 'Each day repeats all the gifts from previous days.'
  };

  var SLIDES = (function () {
    var s = [{ t: 'welcome' }, { t: 'rules' }];
    QUESTIONS.forEach(function (_, i) {
      s.push({ t: 'q', qi: i });
      s.push({ t: 'a', qi: i });
      if (i === 6) s.push({ t: 'half' });
    });
    s.push({ t: 'final' }, { t: 'tb' }, { t: 'tba' }, { t: 'winners' }, { t: 'thanks' });
    return s;
  })();

  var HOST_ACTIONS = ['goto', 'kick', 'reset'];
  var LETTERS = ['A', 'B', 'C', 'D'];

  function init() {
    return { v: 1, slide: 0, revealed: [], tbRevealed: false, players: {}, updated: Date.now() };
  }
  function uid() {
    return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-5);
  }
  function cleanName(n) {
    return String(n == null ? '' : n).replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
  }
  function ok(st, extra) { st.updated = Date.now(); var r = { ok: true }; for (var k in extra) r[k] = extra[k]; return r; }
  function fail(error) { return { ok: false, error: error }; }

  // Moving the host to a slide reveals every answer slide up to and including it.
  function revealThrough(st, idx) {
    for (var i = 0; i <= idx; i++) {
      var s = SLIDES[i];
      if (s.t === 'a' && st.revealed.indexOf(s.qi) < 0) st.revealed.push(s.qi);
      if (s.t === 'tba') st.tbRevealed = true;
    }
    st.revealed.sort(function (a, b) { return a - b; });
  }

  function apply(st, a) {
    a = a || {};
    var p;
    switch (a.type) {
      case 'join': {
        if (a.id && st.players[a.id]) return ok(st, { id: a.id, name: st.players[a.id].name, rejoined: true });
        var name = cleanName(a.name);
        if (!name) return fail('Please enter your name.');
        var list = Object.keys(st.players).map(function (k) { return st.players[k]; });
        var same = list.filter(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })[0];
        if (same) return ok(st, { id: same.id, name: same.name, rejoined: true });
        if (list.length >= MAX_PLAYERS) return fail('The game is full (' + MAX_PLAYERS + ' players). Ask the host for help.');
        var id = uid();
        st.players[id] = { id: id, name: name, answers: {}, tb: null, joined: Date.now() };
        return ok(st, { id: id, name: name });
      }
      case 'answer': {
        p = st.players[a.id];
        if (!p) return fail('Your session expired. Please join again.');
        var qi = parseInt(a.qi, 10);
        if (!(qi >= 0 && qi < QUESTIONS.length)) return fail('Unknown question.');
        if (LETTERS.indexOf(a.letter) < 0) return fail('Pick A, B, C or D.');
        if (st.revealed.indexOf(qi) >= 0) return fail('Answers are closed — the host already revealed this one.');
        p.answers[qi] = a.letter;
        return ok(st, {});
      }
      case 'tiebreak': {
        p = st.players[a.id];
        if (!p) return fail('Your session expired. Please join again.');
        if (st.tbRevealed) return fail('The bonus answer was already revealed.');
        var v = Number(a.value);
        if (!isFinite(v) || v < 0 || v > 100000 || Math.floor(v) !== v) return fail('Enter a whole number between 0 and 100,000.');
        p.tb = v;
        return ok(st, {});
      }
      case 'goto': {
        var i = parseInt(a.slide, 10);
        if (!isFinite(i)) return fail('Invalid slide.');
        i = Math.max(0, Math.min(SLIDES.length - 1, i));
        st.slide = i;
        revealThrough(st, i);
        return ok(st, {});
      }
      case 'kick': {
        if (!st.players[a.pid]) return fail('Player not found.');
        delete st.players[a.pid];
        return ok(st, {});
      }
      case 'reset': {
        var f = init();
        Object.keys(st).forEach(function (k) { delete st[k]; });
        for (var k in f) st[k] = f[k];
        return ok(st, {});
      }
      default:
        return fail('Unknown action.');
    }
  }

  function scoreOf(st, p) {
    var s = 0;
    st.revealed.forEach(function (qi) { if (p.answers[qi] === QUESTIONS[qi].a) s++; });
    return s;
  }
  function inf(d) { return d == null ? Infinity : d; }

  // Rank by score; once the bonus answer is revealed, ties are broken by closeness to 364.
  function ranking(st) {
    var list = Object.keys(st.players).map(function (k) {
      var p = st.players[k];
      return {
        id: p.id, name: p.name, score: scoreOf(st, p),
        answered: Object.keys(p.answers).map(Number).sort(function (a, b) { return a - b; }),
        tb: p.tb,
        dist: (st.tbRevealed && p.tb != null) ? Math.abs(p.tb - TIEBREAK.a) : null
      };
    });
    list.sort(function (x, y) {
      if (y.score !== x.score) return y.score - x.score;
      var dx = inf(x.dist), dy = inf(y.dist);
      if (dx !== dy) return dx < dy ? -1 : 1;
      return x.name.localeCompare(y.name);
    });
    var rank = 0;
    list.forEach(function (p, i) {
      var prev = list[i - 1];
      if (!prev || prev.score !== p.score || prev.dist !== p.dist) rank = i + 1;
      p.rank = rank;
    });
    return list;
  }

  // What a given viewer is allowed to see. Players never receive unrevealed answers.
  function view(st, opts) {
    opts = opts || {};
    var host = !!opts.host;
    var me = opts.id ? st.players[opts.id] : null;
    var rev = {}; st.revealed.forEach(function (q) { rev[q] = true; });
    var ranked = ranking(st);
    var all = Object.keys(st.players).map(function (k) { return st.players[k]; });
    return {
      slide: st.slide, slides: SLIDES, maxPlayers: MAX_PLAYERS, total: QUESTIONS.length,
      questions: QUESTIONS.map(function (q, i) {
        var answered = 0, correct = 0;
        all.forEach(function (p) { if (p.answers[i]) { answered++; if (p.answers[i] === q.a) correct++; } });
        return {
          q: q.q, c: q.c,
          a: (host || rev[i]) ? q.a : null,
          why: (host || rev[i]) ? q.why : null,
          answered: answered,
          correct: rev[i] ? correct : null
        };
      }),
      revealed: st.revealed.slice(), tbRevealed: st.tbRevealed,
      tiebreak: { q: TIEBREAK.q, a: (host || st.tbRevealed) ? TIEBREAK.a : null, why: (host || st.tbRevealed) ? TIEBREAK.why : null },
      players: ranked.map(function (p) {
        return { id: p.id, name: p.name, score: p.score, rank: p.rank, answered: p.answered,
                 tbIn: p.tb != null, tb: (host || st.tbRevealed) ? p.tb : null, dist: p.dist };
      }),
      me: me ? { id: me.id, name: me.name, answers: JSON.parse(JSON.stringify(me.answers)), tb: me.tb } : null,
      host: host, updated: st.updated
    };
  }

  return { MAX_PLAYERS: MAX_PLAYERS, LOCAL_HOST_PIN: LOCAL_HOST_PIN, QUESTIONS: QUESTIONS, TIEBREAK: TIEBREAK,
           SLIDES: SLIDES, HOST_ACTIONS: HOST_ACTIONS, init: init, apply: apply, view: view, ranking: ranking };
});
