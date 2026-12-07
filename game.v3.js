'use strict';

const ShoppingGame = (() => {
  const budget = 3000;
  const catalog = [
    ['おにぎり', '食品', '🍙', 150, 250],
    ['板チョコ', '食品', '🍫', 150, 300],
    ['食パン', '食品', '🍞', 350, 450],
    ['冷凍ピザ', '食品', '🍕', 450, 800],
    ['お米 1kg', '食品', '🍚', 900, 1450],
    ['ミネラルウォーター', '飲料', '💧', 100, 200],
    ['緑茶', '飲料', '🍵', 150, 300],
    ['オレンジジュース', '飲料', '🍊', 350, 550],
    ['牛乳', '飲料', '🥛', 350, 500],
    ['コーヒー豆', '飲料', '☕', 950, 1500],
    ['ポケットティッシュ', '日用品', '🧻', 100, 250],
    ['食器用スポンジ', '日用品', '🧽', 150, 300],
    ['ハンドソープ', '日用品', '🫧', 400, 650],
    ['詰め替え洗剤', '日用品', '🧴', 500, 800],
    ['バスタオル', '日用品', '🧺', 900, 1400],
    ['消しゴム', '文房具', '✏️', 100, 200],
    ['ネームペン', '文房具', '🖊️', 150, 300],
    ['リングノート', '文房具', '📒', 350, 600],
    ['色鉛筆セット', '文房具', '🖍️', 900, 1450],
    ['ペンケース', '文房具', '📐', 950, 1500],
  ].map(([name, category, icon, min, max], id) => ({id, name, category, icon, min, max}));
  const coupons = [
    {min: 1000, flat: 100}, {min: 1500, flat: 200}, {min: 2000, flat: 300},
    {category: '食品', min: 500, rate: 10},
    {category: '飲料', min: 400, flat: 100},
    {category: '日用品', min: 800, rate: 10},
    {category: '文房具', min: 500, flat: 100},
    {count: 3, flat: 150},
    {category: '食品', count: 2, rate: 10},
    {category: '文房具', count: 2, flat: 100},
    {count: 1, rate: 5},
    {category: '日用品', count: 1, rate: 15, cap: 200},
  ].map((coupon, id) => ({id, ...coupon}));
  const advancedCoupons = [
    {count: 5, flat: 250},
    {categoryCount: 3, flat: 200},
    {requiredCategories: ['食品', '飲料'], flat: 150},
    {highestPrice: true, count: 1, rate: 20, cap: 250},
    {min: 3300, flat: 350},
    {requiredCategories: ['日用品', '文房具'], flat: 150},
  ].map((coupon, index) => ({id: coupons.length + index, advanced: true, ...coupon}));

  function sample(items, size, random) {
    const shuffled = [...items];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled.slice(0, size);
  }

  function createRound(random = Math.random, difficulty = 'normal') {
    const items = [
      ...sample(catalog.filter(item => item.min <= 300), 3, random),
      ...sample(catalog.filter(item => item.min >= 350 && item.max <= 800), 4, random),
      ...sample(catalog.filter(item => item.min >= 900), 3, random),
    ];
    const products = sample(items, items.length, random).map(({min, max, ...item}) => ({
      ...item, price: min + 50 * Math.floor(random() * ((max - min) / 50 + 1)),
    }));
    if (difficulty !== 'hard') return {products, coupons: sample(coupons, 5, random)};

    const eligible = calculate(products, advancedCoupons).details
      .filter(detail => detail.applicable).map(detail => detail.coupon);
    const guaranteed = sample(eligible, 2, random);
    const remaining = [...coupons, ...eligible.filter(coupon => !guaranteed.includes(coupon))];
    return {products, coupons: sample([...guaranteed, ...sample(remaining, 3, random)], 5, random)};
  }

  function calculate(products, selectedCoupons) {
    const total = products.reduce((sum, item) => sum + item.price, 0);
    const details = selectedCoupons.map(coupon => {
      const eligible = coupon.category ? products.filter(item => item.category === coupon.category) : products;
      const amount = coupon.category ? eligible.reduce((sum, item) => sum + item.price, 0) : total;
      const categoryCount = coupon.categoryCount
        ? new Set(eligible.map(item => item.category)).size : 0;
      const missingCategories = coupon.requiredCategories?.filter(category =>
        !eligible.some(item => item.category === category)) ?? [];
      const applicable = amount >= (coupon.min ?? 0) && eligible.length >= (coupon.count ?? 0) &&
        categoryCount >= (coupon.categoryCount ?? 0) && missingCategories.length === 0;
      const discountBase = coupon.highestPrice
        ? eligible.reduce((highest, item) => Math.max(highest, item.price), 0) : amount;
      const discount = applicable
        ? Math.min(coupon.cap ?? Infinity, coupon.flat ?? Math.floor(discountBase * coupon.rate / 100))
        : 0;
      return {coupon, applicable, discount, amount, count: eligible.length, categoryCount, missingCategories};
    });
    const discount = Math.min(total, details.reduce((sum, item) => sum + item.discount, 0));
    const payment = total - discount;
    return {products, details, total, discount, payment, balance: budget - payment};
  }

  function solveAll(round) {
    const options = [[]];
    round.coupons.forEach((coupon, i) => {
      options.push([coupon]);
      round.coupons.slice(i + 1).forEach(other => options.push([coupon, other]));
    });
    let bestTotal = 0;
    let solutions = [calculate([], [])];
    for (let mask = 1; mask < 2 ** round.products.length; mask++) {
      const products = round.products.filter((_, index) => mask & (1 << index));
      for (const option of options) {
        const result = calculate(products, option);
        if (result.balance < 0 || result.details.some(detail => !detail.applicable)) continue;
        if (result.total > bestTotal) {
          bestTotal = result.total;
          solutions = [];
        }
        if (result.total === bestTotal) solutions.push(result);
      }
    }
    return solutions.sort((a, b) => a.payment - b.payment || a.details.length - b.details.length);
  }

  return {budget, createRound, calculate, solveAll};
})();
if (typeof module !== 'undefined') module.exports = ShoppingGame;
