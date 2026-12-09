// Token Radar dashboard: renders window.RADAR (data.js, written by main.ts)
// as a filterable, sortable board with a per-protocol detail dialog. The page
// makes no network requests; every number it shows ships in data.js, and the
// detail view recomputes the model so the reader can audit the arithmetic.
(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA) return;

  var state = { q: '', category: 'all', sort: 'implied', live: false };
  var $ = function (id) { return document.getElementById(id); };

  function money(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function pct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function age(days) {
    if (days === null || days === undefined) return 'unknown';
    return days >= 365 ? (days / 365).toFixed(1) + 'y' : days + 'd';
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // The radar-2 model, recomputed in the page from the row's own factors.
  // Momentum is sqrt-damped, category premium prices how much of TVL a future
  // token could claim, breadth rewards multi-chain distribution.
  function recompute(row) {
    var m = DATA.model;
    var g = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d || 0));
    var damped = Math.sign(g) * Math.sqrt(Math.abs(g)) * 4;
    var growthMult = 1 + (damped / 100) * m.growth_weight;
    var days = row.age_days === null ? m.unknown_age_days : row.age_days;
    var maturity = m.maturity_floor +
      (Math.min(Math.max(days, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    return Math.max(1, Math.round(
      row.tvl_usd * m.base_multiple * growthMult * maturity *
      row.category_premium * row.breadth_factor));
  }

  function confidenceWord(c) {
    return c >= 0.85 ? 'high' : c >= 0.65 ? 'medium' : 'low';
  }

  // Farm plan generated from the protocol's category, chains, TVL and age.
  // Each step names the action, its cost and how long it takes.
  function farmPlan(p) {
    var chain = p.chains && p.chains.length ? p.chains[0] : 'its main chain';
    var capital = p.tvl_usd >= 1e9 ? 150 : p.tvl_usd >= 1e8 ? 100 : 50;
    var hold = p.age_days === null ? 30 : p.age_days < 180 ? 60 : p.age_days < 365 ? 45 : 30;
    var cat = (p.category || '').toLowerCase();
    var action;
    if (cat.indexOf('lend') >= 0 || cat.indexOf('cdp') >= 0)
      action = 'Supply $' + capital + ' of USDC to ' + p.name + ' on ' + chain + ' and leave it earning.';
    else if (cat.indexOf('dex') >= 0 || cat.indexOf('yield') >= 0)
      action = 'Add $' + capital + ' of liquidity to the busiest ' + p.name + ' pool on ' + chain + '.';
    else if (cat.indexOf('perpetual') >= 0 || cat.indexOf('derivative') >= 0)
      action = 'Deposit $' + capital + ' margin on ' + p.name + ' and keep one small hedge open.';
    else if (cat.indexOf('bridge') >= 0)
      action = 'Bridge $' + capital + ' of USDC through ' + p.name + ' to ' + chain + ' and use it in the app.';
    else if (cat.indexOf('staking') >= 0 || cat.indexOf('restak') >= 0)
      action = 'Stake $' + capital + ' through ' + p.name + ' and keep the receipt token.';
    else
      action = 'Deposit $' + capital + ' of USDC into ' + p.name + ' on ' + chain + ' and keep the position.';
    var second = p.chains && p.chains.length > 1
      ? 'Mirror a smaller $' + Math.max(25, capital / 2) + ' position on ' + p.chains[1] +
        ' so one excluded deployment cannot void the farm.'
      : 'Top up by $' + Math.max(25, capital / 2) + ' in week two so the balance history shows growth.';
    return [
      ['Open a fresh wallet for this farm only; seed phrase stays offline.', 'under $3 gas', '5 minutes'],
      [action, '$' + capital + ' capital + about $' + (capital >= 150 ? 8 : 4) + ' gas', '15 minutes'],
      ['Touch the protocol weekly: a deposit, swap, borrow or vote.', 'about $2 gas a week', '10 minutes a week'],
      ['Hold at least ' + hold + ' days, spanning more than one snapshot.', '$' + capital + ' stays deployed', hold + ' days'],
      [second, '$' + Math.max(25, capital / 2) + ' extra + about $4 gas', '15 minutes, once'],
      ['Pre-commit an exit: leave if TVL drops 40% or a token launches with no user share.', 'nothing to set', '5 minutes'],
      ['Claim only from links the protocol itself publishes; never pay to claim.', 'no fee to check', '10 minutes'],
      ['Log wallet, dates and transactions so the position can be repeated or unwound.', 'nothing', '5 minutes']
    ];
  }

  function visibleRows() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (!q) return true;
      return (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' +
        (r.chains || []).join(' ')).toLowerCase().indexOf(q) >= 0;
    });
    var key = {
      implied: function (r) { return r.implied_value_usd; },
      tvl: function (r) { return r.tvl_usd; },
      growth: function (r) { return r.change_7d === null ? -Infinity : r.change_7d; },
      age: function (r) { return r.age_days === null ? -1 : r.age_days; },
      confidence: function (r) { return r.confidence; }
    }[state.sort];
    return rows.sort(function (a, b) { return key(b) - key(a); });
  }

  function renderBoard() {
    var rows = visibleRows();
    var max = rows.length ? rows[0].implied_value_usd : 1;
    if (!rows.length) {
      $('board-wrap').innerHTML = '<div class="empty">No protocol matches that filter. ' +
        'Clear the search or pick another category.</div>';
      return;
    }
    var html = '<table><thead><tr><th>Rank</th><th>Protocol</th>' +
      '<th class="hide-sm">Category</th><th class="num">TVL</th><th class="num">7d</th>' +
      '<th class="num hide-sm">Age</th><th class="num">Confidence</th>' +
      '<th class="num">Implied value</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      var word = confidenceWord(r.confidence);
      html += '<tr data-slug="' + esc(r.slug) + '" tabindex="0">' +
        '<td class="rank">' + r.rank + '</td>' +
        '<td><span class="name">' + esc(r.name) + '</span>' +
        '<div class="sub">' + esc((r.chains || []).slice(0, 3).join(', ')) + '</div></td>' +
        '<td class="hide-sm">' + esc(r.category || 'Other') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num ' + (r.change_7d >= 0 ? 'pos' : 'neg') + '">' + pct(r.change_7d) + '</td>' +
        '<td class="num hide-sm">' + age(r.age_days) + '</td>' +
        '<td class="num conf-' + word + '">' + word + ' ' + r.confidence.toFixed(2) + '</td>' +
        '<td class="num">' + money(r.implied_value_usd) +
        '<div class="bar"><i style="width:' + Math.max(2, Math.round(100 * r.implied_value_usd / max)) + '%"></i></div></td></tr>';
    });
    $('board-wrap').innerHTML = html + '</tbody></table>';
    Array.prototype.forEach.call(document.querySelectorAll('tbody tr'), function (tr) {
      tr.addEventListener('click', function () { openDetail(tr.getAttribute('data-slug')); });
      tr.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') openDetail(tr.getAttribute('data-slug'));
      });
    });
  }

  function renderLive() {
    var html = '<table><thead><tr><th>Protocol</th><th class="hide-sm">Category</th>' +
      '<th class="num">TVL</th><th class="num">7d</th><th class="num">Market cap (live)</th>' +
      '</tr></thead><tbody>';
    DATA.live.forEach(function (r) {
      html += '<tr><td><span class="name">' + esc(r.name) + '</span>' +
        '<div class="sub">' + esc((r.chains || []).slice(0, 3).join(', ')) + '</div></td>' +
        '<td class="hide-sm">' + esc(r.category || 'Other') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num ' + (r.change_7d >= 0 ? 'pos' : 'neg') + '">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + money(r.mcap_usd) + '</td></tr>';
    });
    $('board-wrap').innerHTML = html + '</tbody></table>' +
      '<p class="sub" style="margin-top:12px">These tokens already trade, so the market ' +
      'prices them; they are never mixed into the pre-token ranking.</p>';
  }

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    var check = recompute(row);
    var factors = [
      ['TVL', money(row.tvl_usd)], ['7-day growth', pct(row.change_7d)],
      ['Age with no token', age(row.age_days)],
      ['Growth multiplier (damped)', row.growth_multiplier],
      ['Maturity multiplier', row.maturity_multiplier],
      ['Category premium', row.category_premium],
      ['Chain breadth factor', row.breadth_factor],
      ['Confidence', confidenceWord(row.confidence) + ' (' + row.confidence + ')']
    ];
    var html = '<button class="close" type="button" onclick="document.getElementById(\'detail\').close()">Close</button>' +
      '<div class="sub">Rank ' + row.rank + ' of ' + DATA.board_size + ' · records no token</div>' +
      '<h2 id="detail-name">' + esc(row.name) + '</h2>' +
      '<div class="sub">' + esc(row.category || 'Other') + ' on ' +
      esc((row.chains || []).join(', ') || 'an unnamed chain') + '</div>' +
      '<div class="factors">' +
      factors.map(function (f) {
        return '<div class="factor"><span>' + f[0] + '</span><b>' + esc(f[1]) + '</b></div>';
      }).join('') +
      '<div class="factor hero-factor"><span>Implied value</span><b>' +
      money(row.implied_value_usd) + '</b></div></div>' +
      '<p class="sub">Model ' + esc(DATA.model_version) + ' recomputes this row in the page as ' +
      money(check) + (check === row.implied_value_usd
        ? ' — the same number board.json carries.'
        : ' — which differs from the board, so the data would be stale.') +
      ' An estimate of what a token would be worth if the record stayed as it is, not a price.</p>' +
      '<h3>Farm plan</h3><ol class="steps">' +
      farmPlan(row).map(function (s) {
        return '<li>' + esc(s[0]) + '<span class="cost">Cost: ' + esc(s[1]) +
          ' · Time: ' + esc(s[2]) + '</span></li>';
      }).join('') + '</ol>';
    var dialog = $('detail');
    dialog.innerHTML = html;
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
  }

  function init() {
    $('meta').textContent = 'snapshot ' + DATA.as_of + ' · model ' + DATA.model_version;
    $('lede').textContent = DATA.board_size + ' pre-token protocols ranked by implied value: ' +
      'the full ' + DATA.watchlist_size + '-protocol watchlist plus ' + DATA.early_size +
      ' early finds below the $' + (DATA.floor_usd / 1e6) + 'M floor. ' +
      'Click any row for its factor breakdown and farm plan.';
    var total = DATA.rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    $('stats').innerHTML =
      '<div class="stat"><b>' + DATA.board_size + '</b><span>protocols ranked</span></div>' +
      '<div class="stat"><b>' + DATA.watchlist_size + '/' + DATA.watchlist_size + '</b><span>watchlist covered</span></div>' +
      '<div class="stat"><b>' + money(total) + '</b><span>combined implied value</span></div>' +
      '<div class="stat"><b>' + DATA.live_size + '</b><span>live-token, set aside</span></div>';
    var cats = Array.from(new Set(DATA.rows.map(function (r) { return r.category; })
      .filter(Boolean))).sort();
    $('cat').innerHTML = '<option value="all">All categories</option>' + cats.map(function (c) {
      return '<option value="' + esc(c) + '">' + esc(c) + '</option>';
    }).join('');
    $('model-note').innerHTML = '<h2>How implied value is computed</h2>' +
      '<code>implied = round( tvl x 0.25 x (1 + sign(g) sqrt(|g|) x 4 / 100 x 0.5) ' +
      'x maturity x category_premium x breadth )</code>' +
      'One function scores every row; no name is special-cased. Weekly momentum is ' +
      'sqrt-damped so a single whale deposit cannot double a claim. Category premium ' +
      '(perpetuals 1.35, lending/CDP 1.25, DEX 1.20, bridges 0.70, staking wrappers 0.75) ' +
      'prices how much of TVL a future token could claim, and breadth adds 2% per extra ' +
      'chain up to +12%. Confidence says how much of a row was observed rather than defaulted.';
    $('q').addEventListener('input', function (e) { state.q = e.target.value; renderBoard(); });
    $('cat').addEventListener('change', function (e) { state.category = e.target.value; renderBoard(); });
    $('sort').addEventListener('change', function (e) { state.sort = e.target.value; renderBoard(); });
    $('tab-live').addEventListener('click', function () {
      state.live = !state.live;
      this.setAttribute('aria-pressed', String(state.live));
      this.textContent = state.live ? 'Back to pre-token board' : 'Live-token protocols';
      if (state.live) renderLive(); else renderBoard();
    });
    renderBoard();
  }

  init();
})();
