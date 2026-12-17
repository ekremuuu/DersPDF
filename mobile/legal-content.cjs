const template = require('./policies.json');

function readLegalConfig(env) {
  const https = value => {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch {
      return '';
    }
  };
  return {
    publisher: env.DERSPDF_PUBLISHER_NAME?.trim() || '',
    address: env.DERSPDF_PUBLISHER_ADDRESS?.trim() || '',
    privacyUrl: https(env.DERSPDF_PRIVACY_URL),
    termsUrl: https(env.DERSPDF_TERMS_URL),
  };
}

function resolvePolicies({ publisher, address } = {}) {
  if (!publisher) return template;
  const [contact, ...sections] = template.privacy.sections;
  const mailingAddress = address ? 'Tebligat adresi ' + address + '. ' : '';
  return {
    privacy: {
      ...template.privacy,
      sections: [[contact[0], 'Veri sorumlusu ' + publisher + '. ' + mailingAddress +
        'Gizlilik ve veri talepleriniz için aliciekrem007@gmail.com adresine yazabilirsiniz.'], ...sections],
    },
    terms: {
      ...template.terms,
      sections: [['Sağlayıcı ve iletişim','DersPDF sağlayıcısı ' + publisher + '. ' + mailingAddress +
        'Destek ve tüketici talepleri için aliciekrem007@gmail.com adresine yazabilirsiniz.'], ...template.terms.sections],
    },
  };
}

module.exports = { readLegalConfig, resolvePolicies };
