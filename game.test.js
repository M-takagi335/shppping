'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {calculate, createRound, solveAll} = require('./game.v3.js');

const product = (price, category = '食品') => ({price, category});

test('thresholds use original category totals, with cap and flooring', () => {
  const options = [{category: '食品', min: 550, rate: 15, cap: 80}, {min: 1550, flat: 150}];
  const result = calculate([product(550), product(1000, '日用品')], options);
  assert.deepEqual(result.details.map(item => item.discount), [80, 150]);
  assert.equal(result.payment, 1320);
  assert.equal(calculate([product(150)], [{rate: 5}]).discount, 7);
});

test('unmet category and count conditions are reported', () => {
  const result = calculate([product(500), product(600, '飲料')],
    [{category: '食品', count: 2, flat: 100}, {category: '食品', min: 550, rate: 10}]);
  assert.deepEqual(result.details.map(item => [item.applicable, item.discount]), [[false, 0], [false, 0]]);
});

test('payment floor and exact budget boundary', () => {
  assert.equal(calculate([product(100)], [{flat: 150}, {flat: 100}]).payment, 0);
  assert.equal(calculate([product(3000)], []).balance, 0);
  assert.equal(calculate([product(3050)], []).balance, -50);
});

test('advanced coupons check distinct categories, required pairs and one highest-price item', () => {
  const basket = [product(1300), product(1300), product(200, '飲料')];
  const options = [
    {categoryCount: 3, flat: 200},
    {requiredCategories: ['食品', '飲料'], flat: 150},
    {highestPrice: true, count: 1, rate: 20, cap: 250},
  ];
  const result = calculate(basket, options);
  assert.deepEqual(result.details.map(item => item.discount), [0, 150, 250]);
  assert.equal(result.details[0].categoryCount, 2);
  assert.equal(calculate([...basket, product(500, '日用品')], [options[0]]).discount, 200);
  assert.deepEqual(calculate(basket.slice(0, 2), [options[1]]).details[0].missingCategories, ['飲料']);
  assert.equal(calculate([], [options[2]]).details[0].applicable, false);
  assert.equal(calculate([product(950), product(800)], [options[2]]).discount, 190);
});

test('solver maximizes original price and breaks ties by lower payment', () => {
  const products = [product(1500), product(1500, '日用品'), product(400, '飲料')];
  const coupons = [{min: 3000, flat: 150}, {category: '飲料', min: 400, flat: 200},
    {category: '食品', min: 1550, flat: 500}, {min: 3000, flat: 300}];
  const [result] = solveAll({products, coupons});
  assert.equal(result.total, 3400);
  assert.equal(result.payment, 2900);
  assert.deepEqual(result.details.map(item => item.coupon), [coupons[1], coupons[3]]);
});

test('all budget-valid ties are returned, including alternate coupons for the same basket', () => {
  const products = [product(1500), product(1500), product(1600, '飲料')];
  const coupons = [{min: 3100, flat: 100}, {min: 3100, flat: 200}, {count: 3, flat: 500}];
  const solutions = solveAll({products, coupons});
  assert.deepEqual(solutions.map(({total, payment}) => [total, payment]),
    [[3100, 2800], [3100, 2800], [3100, 2900], [3100, 2900], [3100, 3000], [3100, 3000]]);
  assert.equal(solutions[0].products[0], products[0]);
  assert.equal(solutions[1].products[0], products[1]);
  assert.equal(solveAll({products: [product(3000)], coupons: []}).length, 1);
});

function reference(products, coupons) {
  let bestTotal = 0;
  let bestPayment = 0;
  function visit(index, basket, total) {
    if (index < products.length) {
      visit(index + 1, basket, total);
      const item = products[index];
      visit(index + 1, [...basket, item], total + item.price);
      return;
    }
    const discounts = coupons.map(coupon => {
      const eligible = basket.filter(item => !coupon.category || item.category === coupon.category);
      const subtotal = eligible.reduce((sum, item) => sum + item.price, 0);
      if (subtotal < (coupon.min ?? 0) || eligible.length < (coupon.count ?? 0)) return 0;
      const categories = new Set(eligible.map(item => item.category));
      if (categories.size < (coupon.categoryCount ?? 0)) return 0;
      if (coupon.requiredCategories?.some(category => !categories.has(category))) return 0;
      const base = coupon.highestPrice ? Math.max(0, ...eligible.map(item => item.price)) : subtotal;
      return Math.min(coupon.cap ?? Infinity, coupon.flat ?? Math.trunc(base * coupon.rate / 100));
    }).sort((a, b) => b - a);
    const payment = Math.max(0, total - discounts[0] - discounts[1]);
    if (payment <= 3000 && (total > bestTotal || (total === bestTotal && payment < bestPayment))) {
      bestTotal = total;
      bestPayment = payment;
    }
  }
  visit(0, [], 0);
  return [bestTotal, bestPayment];
}

for (const difficulty of ['normal', 'hard']) {
  test(difficulty + ': 200 seeded rounds match an independent solver and maintain price balance', () => {
    let state = 20261207;
    const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    const scores = new Set();
    let couponRounds = 0;
    for (let i = 0; i < 200; i++) {
      const stateBeforeRound = state;
      const round = createRound(random, difficulty);
      const {products, coupons} = round;
      const advanced = coupons.filter(coupon => coupon.advanced);
      if (difficulty === 'hard') {
        assert.ok(advanced.length >= 2);
        assert.ok(calculate(products, advanced).details.every(detail => detail.applicable));
        const nextState = state;
        state = stateBeforeRound;
        assert.deepEqual(products, createRound(random).products);
        state = nextState;
      } else {
        assert.equal(advanced.length, 0);
      }
      assert.equal(products.length, 10);
      assert.equal(coupons.length, 5);
      assert.equal(new Set(products.map(item => item.id)).size, 10);
      assert.equal(new Set(coupons.map(item => item.id)).size, 5);
      assert.deepEqual([products.filter(item => item.price <= 300).length,
        products.filter(item => item.price >= 350 && item.price <= 800).length,
        products.filter(item => item.price >= 900).length], [3, 4, 3]);
      assert.ok(products.every(item => item.price >= 100 && item.price <= 1500 && item.price % 50 === 0));
      const [best, ...alternatives] = solveAll(round);
      assert.deepEqual([best.total, best.payment], reference(products, coupons));
      assert.ok(best.balance >= 0 && best.details.length <= 2 && best.details.every(detail => detail.applicable));
      assert.ok(alternatives.every(result => result.total === best.total &&
        result.balance >= 0 && result.details.every(detail => detail.applicable)));
      scores.add(best.total);
      if (best.total > 3000) couponRounds++;
    }
    assert.ok(scores.size > 5);
    assert.ok(couponRounds >= 180);
  });
}
