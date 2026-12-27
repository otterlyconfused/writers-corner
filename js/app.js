// Nothing to run yet, apart from keeping a copy of the app for when the phone is offline (sw.js).
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((error) => {
    console.error('Offline support could not start:', error);
  });
}
