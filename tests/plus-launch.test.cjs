const assert = require('node:assert/strict');
const { test } = require('node:test');
const vm = require('node:vm');
const { transformFileSync } = require('@babel/core');
const { launchPlan } = require('../mobile/plus-plan.cjs');
const { readLegalConfig, resolvePolicies } = require('../mobile/legal-content.cjs');

const monthly = {
  packageType: 'MONTHLY',
  product: { subscriptionPeriod: 'P1M', productType: 'AUTO_RENEWABLE_SUBSCRIPTION', price: 79.99, priceString: '₺79,99' },
};
const recurring = { recurrenceMode: 1 };
const annual = {
  packageType: 'ANNUAL',
  product: {
    subscriptionPeriod: 'P1Y', price: 799.99, priceString: '₺799,99',
    defaultOption: { isBasePlan: true, fullPricePhase: recurring, pricingPhases: [recurring] },
  },
};

test('both regular store plans use the total price and the matching renewal period', () => {
  assert.deepEqual(launchPlan(monthly, 'ios'), {
    type: 'MONTHLY', package: monthly, name: 'Aylık Plus', renewal: 'Her ay otomatik yenilenir.', price: '₺79,99',
  });
  assert.deepEqual(launchPlan(annual, 'android'), {
    type: 'ANNUAL', package: annual, name: 'Yıllık Plus', renewal: 'Her yıl otomatik yenilenir.', price: '₺799,99',
  });
  assert.equal(launchPlan({ ...monthly, packageType: 'ANNUAL' }, 'ios'), null);
});

test('purchase plans with introductory, prepaid or installment pricing are excluded', () => {
  assert.equal(launchPlan({ ...monthly, product: { ...monthly.product, introPrice: {} } }, 'ios'), null);
  for (const override of [{ isBasePlan: false }, { isPrepaid: true }, { installmentsInfo: {} }, { pricingPhases: [{}, recurring] }]) {
    const defaultOption = { ...annual.product.defaultOption, ...override };
    assert.equal(launchPlan({ ...annual, product: { ...annual.product, defaultOption } }, 'android'), null);
  }
});

test('configured publisher details apply to both legal documents and links accept HTTPS only', () => {
  const config = readLegalConfig({
    DERSPDF_PUBLISHER_NAME: ' Örnek Yayıncı ',
    DERSPDF_PUBLISHER_ADDRESS: ' Örnek adres ',
    DERSPDF_PRIVACY_URL: 'https://example.org/privacy',
    DERSPDF_TERMS_URL: 'http://example.org/terms',
  });
  assert.equal(config.privacyUrl, 'https://example.org/privacy');
  assert.equal(config.termsUrl, '');
  const docs = resolvePolicies(config);
  for (const doc of Object.values(docs)) {
    assert.match(doc.sections[0][1], /Örnek Yayıncı.*Örnek adres/);
  }
});

test('RevenueCat starts after the privacy notice, and restore remains usable with sales closed', async () => {
  const { code } = transformFileSync(require.resolve('../mobile/use-plus'), {
    plugins: ['@babel/plugin-transform-modules-commonjs'],
  });
  async function mount(privacyNoticeSeen) {
    const calls = [];
    const effects = [];
    const sdk = {
      addCustomerInfoUpdateListener() {},
      async getCustomerInfo() { calls.push('customer'); },
      async getOfferings() { calls.push('offers'); },
      async restorePurchases() { calls.push('restore'); },
    };
    const dependencies = {
      react: {
        useState: value => [typeof value === 'function' ? value() : value, () => {}],
        useEffect: fn => effects.push(fn),
        useCallback: fn => fn,
        useRef: current => ({ current }),
      },
      'react-native': { Platform: { OS: 'ios' }, AppState: { addEventListener: () => ({ remove() {} }) } },
      'expo-secure-store': { getItemAsync: async () => null },
      './plus-services': {
        purchaseAvailable: true,
        salesAvailable: false,
        async purchaseStore() { calls.push('configure'); return sdk; },
      },
    };
    const context = { exports: {}, require: id => dependencies[id] || require('../mobile/' + id.slice(2)) };
    vm.runInNewContext(code, context);
    const plus = context.exports.usePlus(privacyNoticeSeen);
    effects.forEach(effect => effect());
    await new Promise(resolve => setImmediate(resolve));
    return { calls, plus };
  }
  const before = await mount(false);
  assert.deepEqual(before.calls, []);
  const after = await mount(true);
  assert.deepEqual(after.calls, ['configure', 'customer']);
  assert.equal(await after.plus.restore(), true);
  assert.deepEqual(after.calls, ['configure', 'customer', 'restore']);
});
