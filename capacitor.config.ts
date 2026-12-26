const config = {
  appId: 'com.sofia.assistant',
  appName: 'Sofia AI',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
    allowNavigation: [
      'ais-pre-3mntvlzntmqeeyeq2u35ui-628138878695.asia-southeast1.run.app',
      'ais-dev-3mntvlzntmqeeyeq2u35ui-628138878695.asia-southeast1.run.app',
      '*.run.app',
    ],
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#07090E',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#07090E',
    },
  },
};

export default config;
