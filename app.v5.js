'use strict';

const game = ShoppingGame;
const app = document.querySelector('#app');
const yen = value => '¥' + value.toLocaleString('ja-JP');
let visiblePrices = true;
let difficulty = 'normal';
let round;
let productIds;
let couponIds;

function couponValue(coupon) {
  return coupon.flat ? yen(coupon.flat) + '引き' : coupon.rate + '% OFF';
}

function couponCondition(coupon) {
  const target = coupon.category || 'お買い物';
  const limit = coupon.cap ? ' · 上限 ' + yen(coupon.cap) : '';
  if (coupon.categoryCount) return coupon.categoryCount + 'カテゴリ以上から購入';
  if (coupon.requiredCategories) return coupon.requiredCategories.join('・') + 'を各1点以上購入';
  if (coupon.highestPrice) return '元値が一番高い商品1点が対象' + limit;
  if (coupon.min) return target + 'の合計 ' + yen(coupon.min) + '以上' + limit;
  if (coupon.count > 1) return target + ' ' + coupon.count + '点以上' + limit;
  return target + 'の合計が対象' + limit;
}

function showPage(content) {
  app.innerHTML = content;
  window.scrollTo(0, 0);
  app.querySelector('h1').focus();
}

function startScreen() {
  showPage(`
    <section class="intro">
      <div class="hero-icon" aria-hidden="true">🧺</div>
      <h1 tabindex="-1">3,000円で、<br>どこまで買える？</h1>
      <p>クーポンを最大2枚使って、予算内で買える商品の<br class="desktop">元値合計をできるだけ大きくしよう。</p>
      <form>
        <fieldset><legend>難易度</legend>
          <label><input type="radio" name="difficulty" value="normal" ${difficulty === 'normal' ? 'checked' : ''}>
            <span><strong>普通</strong><small>定番のクーポンで遊ぶ</small></span></label>
          <label><input type="radio" name="difficulty" value="hard" ${difficulty === 'hard' ? 'checked' : ''}>
            <span><strong>難しい</strong><small>買い回り・セット割などが登場</small></span></label>
        </fieldset>
        <fieldset><legend>プレイ中の価格表示</legend>
          <label><input type="radio" name="prices" value="show" ${visiblePrices ? 'checked' : ''}>
            <span><strong>料金表示あり</strong><small>価格と残額を見ながら選ぶ</small></span></label>
          <label><input type="radio" name="prices" value="hide" ${!visiblePrices ? 'checked' : ''}>
            <span><strong>料金表示なし</strong><small>答え合わせで価格を公開</small></span></label>
        </fieldset>
        <button class="primary">買い物をはじめる <span aria-hidden="true">→</span></button>
      </form>
    </section>`);
  app.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    const settings = new FormData(event.currentTarget);
    visiblePrices = settings.get('prices') === 'show';
    difficulty = settings.get('difficulty');
    round = game.createRound(Math.random, difficulty);
    productIds = new Set();
    couponIds = new Set();
    shoppingScreen();
  });
}

function shoppingScreen() {
  showPage(`
    <div class="heading"><p class="mode">${difficulty === 'hard' ? '難しい' : '普通'} · ${visiblePrices ? '料金表示あり' : '料金表示なし'}</p>
      <h1 tabindex="-1">買い物をしよう</h1></div>
    <div class="shop">
      <section class="products"><h2>商品棚 <span>10点</span></h2>
        <div class="product-grid">${round.products.map(item => `
          <button class="product" data-product="${item.id}" aria-pressed="false">
            <span class="check" aria-hidden="true">✓</span>
            <span class="product-icon" aria-hidden="true">${item.icon}</span>
            <small>${item.category}</small><strong>${item.name}</strong>
            ${visiblePrices ? '<b>' + yen(item.price) + '</b>' : ''}
          </button>`).join('')}</div>
      </section>
      <section class="coupons"><h2>クーポン <span>最大2枚</span></h2>
        <div class="coupon-grid">${round.coupons.map(coupon => `
          <button class="coupon" data-coupon="${coupon.id}" aria-pressed="false">
            <span class="check" aria-hidden="true">✓</span>
            <strong>${couponValue(coupon)}</strong><small>${couponCondition(coupon)}</small>
          </button>`).join('')}</div>
        <p id="notice" role="status"></p>
      </section>
      <aside class="panel cart"><h2>買い物かご</h2>
        <div id="cart"></div><button id="finish" class="primary">買い物を完了する <span aria-hidden="true">→</span></button>
      </aside>
    </div>`);
  const notice = app.querySelector('#notice');
  app.querySelectorAll('[data-product], [data-coupon]').forEach(button => {
    button.addEventListener('click', () => {
      const isProduct = button.hasAttribute('data-product');
      const ids = isProduct ? productIds : couponIds;
      const id = Number(isProduct ? button.dataset.product : button.dataset.coupon);
      if (!ids.has(id) && !isProduct && ids.size === 2) {
        notice.textContent = '使用できるのは2枚までです。選択中のクーポンを解除してください。';
        return;
      }
      if (ids.has(id)) ids.delete(id);
      else ids.add(id);
      notice.textContent = '';
      button.setAttribute('aria-pressed', ids.has(id));
      updateCart();
    });
  });
  app.querySelector('#finish').addEventListener('click', resultScreen);
  updateCart();
}

function currentResult() {
  return game.calculate(round.products.filter(item => productIds.has(item.id)),
    round.coupons.filter(coupon => couponIds.has(coupon.id)));
}

function totals(result) {
  const balanceLabel = result.balance < 0 ? '予算超過' : '予算残額';
  return `<dl class="totals">
    <div><dt>商品の元値合計</dt><dd>${yen(result.total)}</dd></div>
    <div><dt>割引合計</dt><dd>${result.discount ? '−' : ''}${yen(result.discount)}</dd></div>
    <div class="payment"><dt>支払い</dt><dd>${yen(result.payment)}</dd></div>
    <div><dt>${balanceLabel}</dt><dd class="${result.balance < 0 ? 'negative' : ''}">${yen(Math.abs(result.balance))}</dd></div>
  </dl>`;
}

function updateCart() {
  const result = currentResult();
  app.querySelector('#cart').innerHTML = `
    <p class="selection" aria-live="polite">商品 ${productIds.size}点 · クーポン ${couponIds.size}/2枚</p>
    ${result.products.length ? '<ul class="cart-items">' + result.products.map(item => '<li>' + item.name + '</li>').join('') + '</ul>' : ''}
    ${result.details.length ? '<ul class="cart-items">' + result.details.map(({coupon}) => '<li>' + couponValue(coupon) + '（' + couponCondition(coupon) + '）</li>').join('') + '</ul>' : ''}
    ${visiblePrices ? totals(result) : '<p class="muted">価格と割引額は結果画面で公開します。</p>'}`;
}

function failureReason(detail) {
  const {coupon, amount, count} = detail;
  if (coupon.categoryCount) return detail.categoryCount + 'カテゴリ ／ 必要数 ' + coupon.categoryCount + 'カテゴリ';
  if (coupon.requiredCategories) return detail.missingCategories.join('・') + 'が未選択';
  if (coupon.highestPrice) return '商品を1点以上選択してください';
  const target = coupon.category || '商品の';
  if (coupon.min && amount < coupon.min) {
    return target + '合計 ' + yen(amount) + ' ／ 必要額 ' + yen(coupon.min);
  }
  return (coupon.category || '商品') + ' ' + count + '点 ／ 必要数 ' + coupon.count + '点';
}

function receiptItem(item) {
  return `<li><span>${item.icon} ${item.name}<small>${item.category}</small></span><b>${yen(item.price)}</b></li>`;
}

function receipt(title, result) {
  return `<section class="panel receipt"><h2>${title}</h2>
    <h3>商品</h3>
    ${result.products.length ? '<ul class="receipt-list">' + result.products.map(receiptItem).join('') + '</ul>' : '<p class="muted">商品なし</p>'}
    <h3>クーポン</h3>
    ${result.details.length ? '<ul class="receipt-list">' + result.details.map(detail => `
      <li><span>${couponValue(detail.coupon)}<small>${couponCondition(detail.coupon)}</small>
        ${detail.applicable ? '' : '<small class="negative">条件未達 · ' + failureReason(detail) + '</small>'}</span>
        <b>${detail.applicable ? '−' + yen(detail.discount) : '不適用'}</b></li>`).join('') + '</ul>' : '<p class="muted">クーポンなし</p>'}
    ${totals(result)}</section>`;
}

function resultScreen() {
  const player = currentResult();
  const solutions = game.solveAll(round);
  const [best] = solutions;
  const gap = best.total - player.total;
  let solutionIndex = 0;
  showPage(`
    <div class="heading"><p class="mode ${player.balance < 0 ? 'negative' : ''}">${player.balance < 0 ? '失敗 · 予算オーバー' : '成功 · 予算内'}</p>
      <h1 tabindex="-1">買い物の結果</h1></div>
    <div class="comparison">
      <p>この組み合わせなら、元値合計 <strong>${yen(best.total)}</strong> 分の商品を購入できました！</p>
      <p>${gap === 0 && player.balance >= 0 ? '<strong>最適解達成！</strong>' :
        '元値合計の差は <strong>' + yen(Math.abs(gap)) + '</strong>' +
        (gap < 0 ? '（あなたの元値合計は予算超過）' : '') + '。'}</p>
    </div>
    <div class="results">
      ${receipt('あなたの買い物', player)}
      <div>
        <div id="solution">${receipt('最適解', best)}</div>
        ${solutions.length > 1 ? '<button id="next-solution" class="primary" aria-controls="solution">次の最適解 →</button><p id="solution-position" class="selection" role="status">1 / ' + solutions.length + ' 件</p>' : ''}
      </div>
    </div>
    <section class="panel coupon-review">
      <h2>今回出たクーポン</h2>
      <ul class="receipt-list">${round.coupons.map(coupon => `
        <li><span><strong>${couponValue(coupon)}</strong><small>${couponCondition(coupon)}</small></span></li>`).join('')}
      </ul>
    </section>
    <details class="panel price-list"${visiblePrices ? '' : ' open'}><summary>今回の商品棚の価格一覧</summary>
      <ul class="receipt-list">${round.products.map(receiptItem).join('')}</ul>
    </details>
    <button id="restart" class="primary again">もう一度遊ぶ <span aria-hidden="true">↻</span></button>`);
  app.querySelector('#restart').addEventListener('click', startScreen);
  app.querySelector('#next-solution')?.addEventListener('click', () => {
    solutionIndex = (solutionIndex + 1) % solutions.length;
    app.querySelector('#solution').innerHTML = receipt('最適解', solutions[solutionIndex]);
    app.querySelector('#solution-position').textContent = (solutionIndex + 1) + ' / ' + solutions.length + ' 件';
    app.querySelector('#solution h2').scrollIntoView({block: 'start'});
  });
}

startScreen();
