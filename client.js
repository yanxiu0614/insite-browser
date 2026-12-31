window.__ModuleLoader__.load({id:`insite-browser`,factory:require=>{var module={exports:{}};var exports=module.exports;Object.defineProperty(exports,Symbol.toStringTag,{value:`Module`});
let react=require("react");
const PANEL_ID=`preview-proxy`;
const inject=[`slots`];
function PreviewIcon({size}){
  const s=size||16;
  // Browser window + globe: unambiguous "web browser" iconography
  return react.createElement(`svg`,{width:s,height:s,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:1.8,strokeLinecap:`round`,strokeLinejoin:`round`,'aria-hidden':true},
    react.createElement(`rect`,{x:3,y:4,width:18,height:16,rx:3}),
    react.createElement(`path`,{d:`M3 8.5h18`}),
    react.createElement(`circle`,{cx:6.2,cy:6.25,r:0.9,fill:`currentColor`,stroke:`none`}),
    react.createElement(`circle`,{cx:12,cy:14.3,r:3.9}),
    react.createElement(`path`,{d:`M8.1 14.3h7.8`}),
    react.createElement(`ellipse`,{cx:12,cy:14.3,rx:1.7,ry:3.9})
  );
}
function lastSrc(){
  try{
    var it=JSON.parse(localStorage.getItem(`__dsh_preview_last`)||`null`);
    if(it&&typeof it.p===`string`&&it.p.indexOf(`/preview`)===0)return it.p;
  }catch(e){}
  return `/preview/`;
}
function PreviewPanel(){
  return react.createElement(`div`,{style:{width:`100%`,height:`100%`,minHeight:0,display:`flex`,flexDirection:`column`,flex:1}},
    react.createElement(`iframe`,{src:lastSrc(),name:`__dsh_preview_embed`,title:`浏览器`,allow:`clipboard-read; clipboard-write`,style:{flex:1,width:`100%`,height:`100%`,border:0,display:`block`,minHeight:0,background:`transparent`}})
  );
}
function apply(ctx){
  ctx.slots.inject(`sidebar.panellist`,()=>ctx.slots.register({name:`sidebar.panellist`,id:PANEL_ID,order:5,label:`浏览器`},PreviewIcon));
  ctx.slots.inject(`main`,()=>ctx.slots.register({name:`main`,key:PANEL_ID},PreviewPanel));
}
exports.apply=apply;exports.inject=inject;return module.exports},meta:()=>({stylesheets:{}})});
