// Private editions use the same verified images and recorded chapter runs
// as the screen browser. An explicit input folder selects a single test run.
const fs=require('node:fs');
const path=require('node:path');
const trial=process.env.TRIAL_DIR||'dist/new';
const reference=process.env.APPPATH_PRIVATE_REFERENCE==='1';
const root=reference ? process.env.REFERENCE_OUT||path.join(trial,'reference') : trial;
function chapterFolder(id){
  if(process.env.CHAPTERS_OUT)return path.join(process.env.CHAPTERS_OUT,id);
  const recorded=path.join(root,'chapter-links',id);
  if(reference&&fs.existsSync(path.join(recorded,'summary.json')))return recorded;
  return path.join(root,'chapters',id);
}
module.exports={
  dir:process.env.PGMAPS_CAPTURE_DIR||path.join(root,'verified'),
  stories:process.env.STORIES_OUT||path.join(root,'stories'),
  reader:process.env.READER_OUT||path.join(root,'reader'),
  chapterFolder
};
