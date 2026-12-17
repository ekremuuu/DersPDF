const periods = {
  MONTHLY: { iso: 'P1M', name: 'Aylık Plus', renewal: 'Her ay otomatik yenilenir.' },
  ANNUAL: { iso: 'P1Y', name: 'Yıllık Plus', renewal: 'Her yıl otomatik yenilenir.' },
};

function launchPlan(pkg, platform) {
  const period = periods[pkg?.packageType];
  const product = pkg?.product;
  if (!period || !product || product.subscriptionPeriod !== period.iso || !product.priceString || !(product.price > 0)) return null;

  // The first release displays the standard recurring price only. Store offers can be applied automatically.
  if (platform === 'ios') {
    if (product.productType !== 'AUTO_RENEWABLE_SUBSCRIPTION' || product.introPrice || product.installmentsInfo) return null;
  } else if (platform === 'android') {
    const option = product.defaultOption;
    if (!option?.isBasePlan || option.isPrepaid || option.installmentsInfo ||
        option.pricingPhases?.length !== 1 || option.fullPricePhase?.recurrenceMode !== 1) return null;
  } else {
    return null;
  }

  return { type: pkg.packageType, package: pkg, name: period.name, renewal: period.renewal, price: product.priceString };
}

module.exports = { launchPlan };
