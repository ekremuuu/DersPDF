const {readLegalConfig}=require('./mobile/legal-content.cjs');

module.exports = ({config})=>{
  const legal=readLegalConfig(process.env);
  const legalReady=!!(legal.publisher&&legal.address&&legal.privacyUrl&&legal.termsUrl);
  const rewardedAds=legalReady&&process.env.DERSPDF_ENABLE_REWARDED_ADS==='true';
  return {
    ...config,
    extra:{
      ...config.extra,
      derspdfLegal:legal,
      derspdfTestReset:process.env.DERSPDF_TEST_RESET==='true'&&process.env.EAS_BUILD_PROFILE!=='production',
      derspdfTestPlusPreview:process.env.DERSPDF_TEST_PLUS_PREVIEW==='true'&&process.env.EAS_BUILD_PROFILE!=='production',
      derspdfPlusSales:legalReady&&process.env.DERSPDF_ENABLE_PLUS_SALES==='true',
      derspdfTestAds:process.env.DERSPDF_TEST_ADS==='true'&&process.env.EAS_BUILD_PROFILE!=='production',
      derspdfAds:{
        android:rewardedAds&&!!process.env.DERSPDF_ADMOB_ANDROID_APP_ID,
        ios:rewardedAds&&!!process.env.DERSPDF_ADMOB_IOS_APP_ID,
      },
    },
    plugins:[
      ...(config.plugins||[]),
      'expo-video',
      ['react-native-google-mobile-ads',{
        androidAppId:process.env.DERSPDF_ADMOB_ANDROID_APP_ID||'ca-app-pub-3940256099942544~3347511713',
        iosAppId:process.env.DERSPDF_ADMOB_IOS_APP_ID||'ca-app-pub-3940256099942544~1458002511',
        delayAppMeasurementInit:true,
      }],
    ],
  };
};
