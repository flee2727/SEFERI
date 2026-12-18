const { withGradleProperties } = require('expo/config-plugins');

// #232: Room/WorkManager crashed before JS with R8 enabled.
// Preserve release mode and signing; disable native shrinking until a minified cold start passes.
module.exports = function withStableAndroidRelease(config) {
  return withGradleProperties(config, (config) => {
    const keys = ['android.enableMinifyInReleaseBuilds', 'android.enableShrinkResourcesInReleaseBuilds'];
    config.modResults = config.modResults.filter((item) => item.type !== 'property' || !keys.includes(item.key));
    for (const key of keys) {
      config.modResults.push({ type: 'property', key, value: 'false' });
    }
    return config;
  });
};
