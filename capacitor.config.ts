import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.alislahint.app',
  appName: 'PROBASHLINK',
  webDir: 'public',
  server: {
    url: 'https://alislahint.com', // আপনার ওয়েবসাইটের লিংক
    cleartext: true
  }
};

export default config;
