// Public files only. Never copy the developer's checkout into the site.
export const sampleDir = 'samples/app/src/main/java/dev/apppath/samples';
export const composeAsset = (name) => name.replace(/^samples\//, sampleDir + '/');
export const composeFiles = [
  'index.html',
  'source.css',
  'source.js',
  'parse.js',
  'render.js',
  'render.css',
  'samples/Collection.kt',
  'samples/Preferences.kt',
];
