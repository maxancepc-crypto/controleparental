const { withAndroidManifest } = require('@expo/config-plugins');

module.exports = function withUsageStats(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    const permissions = manifest['uses-permission'] || [];
    const permissionName = 'android.permission.PACKAGE_USAGE_STATS';
    if (!permissions.some((permission) => permission.$?.['android:name'] === permissionName)) {
      manifest['uses-permission'] = [
        ...permissions,
        { $: { 'android:name': permissionName } },
      ];
    }
    return config;
  });
};
