export * from 'expo-web-browser';
// A promise, as on an iPhone. The web version gives nothing back.
export const dismissBrowser = async () => ({ type: 'dismiss' });
