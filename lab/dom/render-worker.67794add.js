import{o}from"./runtime-shared.131bad3b.js";var a=o({post:(e,s)=>self.postMessage(e,s||[]),scope:self,canMigrate:!0});self.onmessage=async({data:e})=>{if(await a.handle(e)==="dispose")self.close()};
