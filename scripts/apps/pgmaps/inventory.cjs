// One source of counts for the route selectors, evidence and gallery.
const groups=require('./pages.json');
const maps=require('./catalogue.json');
const projects=require('./projects.json');
const app=Object.values(groups).flat().length;
const project=Object.values(projects).flat().length;
const all=[...Object.values(groups).flat(),...maps,...Object.values(projects).flat()];
if(new Set(all.map(([id])=>id)).size!==all.length)throw Error('Duplicate PGMaps route');
const entries=all.length;
module.exports={app,project,maps:maps.length,entries,all};
