/* Ảnh từng nhúng base64 trong tệp này đã được tách thành tệp thật dưới public/ (16/12/2026),
   nên trình duyệt chỉ tải ảnh nào game thật sự dùng và cache được từng ảnh.
   Tệp chỉ còn phần chuyển hướng sang bộ ảnh Blender mới (window.CAT_GAME_BLENDER_ART).
   Mở trang với ?art=classic để dùng bộ ảnh cũ. */
(() => {
const artPack=new URLSearchParams(location.search).get("art")==="classic"?null:window.CAT_GAME_BLENDER_ART;
if(!artPack)return;
const base=new URL('.',location.href);
function resolve(input) { if(typeof input !== 'string' || /^(data:|blob:)/i.test(input))return input; let u;try{u=new URL(input,base)}catch{return input} if(!u.href.startsWith(base.href))return input;const key=decodeURI(u.pathname.slice(base.pathname.length)); return Object.hasOwn(artPack,key)?new URL(artPack[key],base).href:input;}
const xhrOpen=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u,...args){return xhrOpen.call(this,m,resolve(String(u)),...args)};
const imageSrc=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');if(imageSrc?.set)Object.defineProperty(HTMLImageElement.prototype,'src',{...imageSrc,set(url){imageSrc.set.call(this,resolve(String(url)))}});
})()
