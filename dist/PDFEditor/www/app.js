'use strict';
pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
const $ = id => document.getElementById(id);
const fonts = {song:'"SimSun", "Songti SC", serif',sans:'"Microsoft YaHei", "SimHei", sans-serif',kai:'"KaiTi", "STKaiti", serif'};
let pdf = null, source = null, fileName = '', pageNum = 1, zoom = 1, pageW = 595, pageH = 842;
let objects = [], selected = null, tool = 'select', history = [], future = [], rendering = null, renderVersion = 0, busy = false;
const clone = value => JSON.parse(JSON.stringify(value));
const current = () => objects.find(o => o.id === selected);
const uid = () => crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
function toast(text) { $('toast').textContent=text; $('toast').classList.add('show'); clearTimeout(toast.timer); toast.timer=setTimeout(()=>$('toast').classList.remove('show'),3200); }
function fail(e) { console.error(e); toast(e.message || String(e)); $('status').textContent='操作未完成，请检查提示'; }
function snapshot() { history.push(clone(objects)); if(history.length>60)history.shift(); future=[]; updateHistory(); }
function updateHistory(){ $('undo').disabled=!history.length; $('redo').disabled=!future.length; }
function undo(){if(!history.length)return;future.push(clone(objects));objects=history.pop();selected=null;refresh();updateHistory();}
function redo(){if(!future.length)return;history.push(clone(objects));objects=future.pop();selected=null;refresh();updateHistory();}
function setTool(value){tool=value;document.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('active',b.dataset.tool===value));$('overlay').classList.toggle('draw',['text','whiteout'].includes(tool));$('textLayer').hidden=tool!=='replace';$('toolLabel').textContent=({select:'选择对象以调整位置',text:'点击空白处，添加文字',replace:'点击原文字，覆盖后重新输入',whiteout:'按住拖动，框选需要遮盖的区域'})[tool];}
async function loadPDF(bytes,name){
 if(busy)throw Error('正在打开文档，请稍候'); busy=true;$('paper').inert=true;$('editPage').disabled=true;
 try{ const data=new Uint8Array(bytes);const loaded=await pdfjsLib.getDocument({data:data.slice(),cMapUrl:'vendor/cmaps/',cMapPacked:true,standardFontDataUrl:'vendor/standard_fonts/'}).promise;
 pdf=loaded;source=data;fileName=name;objects=[];history=[];future=[];selected=null;pageNum=1;$('filename').textContent=name;$('empty').hidden=true;$('paperWrap').hidden=false;buildPages();await fit();updateHistory();$('status').textContent='已打开 · 选择工具开始填写'; }
 finally{busy=false;$('paper').inert=false;}
}
function buildPages(){ $('pages').replaceChildren();for(let n=1;n<=pdf.numPages;n++){const b=document.createElement('button');b.textContent=`▤　 第 ${n} 页`;b.classList.toggle('active',n===pageNum);b.onclick=async()=>{pageNum=n;selected=null;buildPages();await renderPage();};$('pages').append(b);}}
async function fit(){if(!pdf)return;const p=await pdf.getPage(pageNum);const width=p.getViewport({scale:1}).width;zoom=Math.min(1.4,Math.max(.3,($('workspace').clientWidth-85)/width));await renderPage();}
async function renderPage(){
 if(!pdf)return; $('editPage').disabled=true;const version=++renderVersion;
 if(rendering){rendering.cancel();try{await rendering.promise;}catch{}}
 const p=await pdf.getPage(pageNum);if(version!==renderVersion)return;
 const base=p.getViewport({scale:1});pageW=base.width;pageH=base.height;
 $('paper').style.width=`${pageW*zoom}px`;$('paper').style.height=`${pageH*zoom}px`;
 const ratio=Math.min(window.devicePixelRatio||1,2);const viewport=p.getViewport({scale:zoom*ratio});const canvas=$('pdfCanvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
 rendering=p.render({canvasContext:canvas.getContext('2d'),viewport});try{await rendering.promise;}catch(e){if(e.name==='RenderingCancelledException')return;throw e;}
 if(version!==renderVersion)return;
 $('zoomValue').textContent=`${Math.round(zoom*100)}%`;$('pageStatus').textContent=`第 ${pageNum} / ${pdf.numPages} 页 · ${Math.round(pageW)} × ${Math.round(pageH)} pt`;
 const text=await p.getTextContent();if(version!==renderVersion)return;$('textLayer').replaceChildren();
 const rows=[];const view=p.getViewport({scale:zoom});for(const item of text.items){if(!item.str.trim())continue;const transform=pdfjsLib.Util.transform(view.transform,item.transform);const height=Math.hypot(transform[2],transform[3]);const style=text.styles[item.fontName];const ascent=style?.ascent??.85;const x=transform[4]/zoom,y=(transform[5]-height*ascent)/zoom,w=Math.max(item.width,8),h=height/zoom*1.2;const hit=document.createElement('div');hit.className='hit';Object.assign(hit.style,{left:`${x*zoom}px`,top:`${y*zoom}px`,width:`${w*zoom}px`,height:`${h*zoom}px`});hit.title=`点击覆盖修改：${item.str}`;const original={id:uid(),page:pageNum,type:'text',x:Math.max(0,x),y:Math.max(0,y),w,h,text:item.str,font:'song',size:Math.max(6,height/zoom),color:'#000000',bold:false,opacity:1,cover:true};
 const last=rows.at(-1);
 if(last&&Math.abs(last.y-y)<original.size*.25&&x>=last.x&&x-last.x-last.w<original.size*2){
  if(x-last.x-last.w>original.size*.25)last.text+=' ';
  last.text+=item.str;last.w=Math.max(last.w,x+w-last.x);last.h=Math.max(last.h,h);
 }else rows.push({...original});
 hit.onclick=()=>{snapshot();const o={...original,before:item.str,id:uid()};objects.push(o);selected=o.id;setTool('select');refresh();$('textContent').focus();$('textContent').select();};$('textLayer').append(hit);}
 $('editPage').disabled=false;
 $('editPage').onclick=()=>editPage(rows);
 refresh();
}
function editPage(rows){
 if(!rows.length)return toast('本页没有可识别原文，扫描件需要先做 OCR');
 const dialog=$('pageEditor'),field=$('pageText');
 const lines=rows.map(row=>{
  const edits=objects.filter(o=>o.page===pageNum&&o.cover&&o.y>=row.y-1&&o.y<row.y+row.h/2&&o.x>=row.x-1&&o.x<row.x+row.w);
  let text=row.text;
  for(const o of edits){
   if(o.w>=row.w-1)text=o.text;
   else if(o.before)text=text.replace(o.before,()=>o.text);
  }
  return {row,edits,text};
 });
 const before=lines.map(l=>l.text).join('\n');
 field.value=before;
 $('pageTitle').textContent='整页编辑 · 第 '+pageNum+' 页';
 $('cancelPage').onclick=()=>dialog.close();
 $('applyPage').onclick=()=>{
  dialog.close();
  if(field.value===before)return;
  const values=field.value.split('\n');
  let end=lines.length;
  while(values.length<end&&end&&values.length&&values.at(-1)===lines[end-1].text){end--;values.pop();}
  snapshot();
  for(let i=0;i<end;i++){
   const {row,edits,text}=lines[i];
   const value=i===end-1?values.slice(i).join('\n'):(values[i]??'');
   if(value===text)continue;
   objects=objects.filter(o=>!edits.includes(o));
   if(value!==row.text)objects.push({...row,id:uid(),text:value});
  }
  selected=null;setTool('select');refresh();
 };
 dialog.showModal();field.focus();field.setSelectionRange(0,0);
}
function measure(o){const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');ctx.font=`${o.bold?'bold ':''}${o.size}px ${fonts[o.font]}`;const lines=o.text.split('\n');return {w:Math.max(12,...lines.map(line=>ctx.measureText(line).width))+2,h:Math.max(o.size*1.35,lines.length*o.size*1.35)};}
function refresh(){
 $('overlay').replaceChildren();for(const o of objects.filter(o=>o.page===pageNum)){
 if(o.type==='text'&&!o.cover)Object.assign(o,measure(o));
 const el=document.createElement('div');el.className=`object${o.id===selected?' selected':''}`;el.dataset.id=o.id;Object.assign(el.style,{left:`${o.x*zoom}px`,top:`${o.y*zoom}px`,width:`${o.w*zoom}px`,height:`${o.h*zoom}px`,opacity:o.opacity,zIndex:objects.indexOf(o)+1});
 if(o.type==='text'){const t=document.createElement('div');t.className='text-view';t.textContent=o.text;Object.assign(t.style,{fontFamily:fonts[o.font],fontSize:`${o.size*zoom}px`,fontWeight:o.bold?'bold':'normal',color:o.color});el.append(t);if(o.cover)el.style.background='#fff';}
 else if(o.type==='image'){const img=document.createElement('img');img.src=o.data;img.alt='插入的图片';el.append(img);}else el.style.background='#fff';
 if(o.id===selected){const handle=document.createElement('div');handle.className='handle';el.append(handle);const tag=document.createElement('div');tag.className='tag';tag.textContent=({text:'文字',image:'图片',whiteout:'遮盖'})[o.type];el.append(tag);}
 el.onpointerdown=e=>beginMove(e,o,el);el.ondblclick=()=>{if(o.type==='text'){$('textContent').focus();$('textContent').select();}};$('overlay').append(el);
 }updateProperties();$('status').textContent=pdf?`本页 ${objects.filter(o=>o.page===pageNum).length} 个编辑对象 · Ctrl+Z 撤销`:'准备就绪';
}
function updateProperties(){const o=current();$('properties').hidden=!o;$('selectionTitle').textContent=o?({text:'文字属性',image:'图片属性',whiteout:'遮盖区域'})[o.type]:'排好每一处细节';$('selectionHint').hidden=!!o;if(!o)return;
 $('textInputLabel').hidden=o.type!=='text';$('textProps').hidden=o.type!=='text';$('aspectLabel').hidden=o.type!=='image';$('opacityLabel').hidden=o.type==='whiteout';
 if(o.type==='text'){$('textContent').value=o.text;$('fontFamily').value=o.font;$('fontSize').value=o.size;$('color').value=o.color;$('bold').checked=o.bold;}
 for(const [id,key] of [['posX','x'],['posY','y'],['objWidth','w'],['objHeight','h']])$(id).value=Number(o[key].toFixed(1));$('opacity').value=o.opacity;
}
function point(e){const r=$('paper').getBoundingClientRect();return{x:Math.max(0,Math.min(pageW,(e.clientX-r.left)/zoom)),y:Math.max(0,Math.min(pageH,(e.clientY-r.top)/zoom))};}
function beginMove(e,o,el){if(e.button!==0)return;e.stopPropagation();e.preventDefault();selected=o.id;const start=point(e),initial=clone(o),resize=e.target.classList.contains('handle');snapshot();refresh();const active=$('overlay').querySelector(`[data-id="${o.id}"]`);active.setPointerCapture(e.pointerId);
 active.onpointermove=ev=>{const p=point(ev),dx=p.x-start.x,dy=p.y-start.y;if(resize){if(o.type==='text'){o.size=Math.max(4,Math.min(150,initial.size*Math.max(.2,(initial.w+dx)/initial.w)));if(o.cover){o.w=Math.max(4,initial.w+dx);o.h=Math.max(4,initial.h+dy);}}else{let w=Math.min(pageW-o.x,Math.max(5,initial.w+dx)),h=Math.min(pageH-o.y,Math.max(5,initial.h+dy));if(o.type==='image'&&$('lockAspect').checked){const factor=Math.min(w/initial.w,h/initial.h);w=initial.w*factor;h=initial.h*factor;}o.w=w;o.h=h;}}else{o.x=Math.max(0,Math.min(pageW-o.w,initial.x+dx));o.y=Math.max(0,Math.min(pageH-o.h,initial.y+dy));}
 Object.assign(active.style,{left:`${o.x*zoom}px`,top:`${o.y*zoom}px`,width:`${o.w*zoom}px`,height:`${o.h*zoom}px`});const t=active.querySelector('.text-view');if(t)t.style.fontSize=`${o.size*zoom}px`;};active.onpointerup=()=>refresh();active.onpointercancel=()=>refresh();
}
$('overlay').onpointerdown=e=>{if(e.target!==$('overlay')||!pdf)return;e.stopPropagation();const p=point(e);if(tool==='text'){snapshot();const o={id:uid(),page:pageNum,type:'text',x:p.x,y:p.y,w:100,h:18,text:'输入文字',font:'song',size:12,color:'#000000',bold:false,opacity:1};objects.push(o);selected=o.id;setTool('select');refresh();$('textContent').focus();$('textContent').select();}else if(tool==='whiteout'){const box=document.createElement('div');box.className='drag-box';$('overlay').append(box);$('overlay').setPointerCapture(e.pointerId);let end=p;const update=()=>Object.assign(box.style,{left:`${Math.min(p.x,end.x)*zoom}px`,top:`${Math.min(p.y,end.y)*zoom}px`,width:`${Math.abs(end.x-p.x)*zoom}px`,height:`${Math.abs(end.y-p.y)*zoom}px`});$('overlay').onpointermove=ev=>{end=point(ev);update();};$('overlay').onpointerup=()=>{$('overlay').onpointermove=null;$('overlay').onpointerup=null;if(Math.abs(end.x-p.x)>2&&Math.abs(end.y-p.y)>2){snapshot();const o={id:uid(),page:pageNum,type:'whiteout',x:Math.min(p.x,end.x),y:Math.min(p.y,end.y),w:Math.abs(end.x-p.x),h:Math.abs(end.y-p.y),opacity:1};objects.push(o);selected=o.id;}refresh();};}};
$('paper').addEventListener('pointerdown',e=>{if(!e.target.closest('.object')&&tool==='select'){selected=null;refresh();}});
function bindProperty(id,key,convert=x=>x){$(id).onchange=()=>{const o=current();if(!o)return;const value=convert($(id).type==='checkbox'?$(id).checked:$(id).value);if(typeof value==='number'&&!Number.isFinite(value))return;snapshot();const oldW=o.w,oldH=o.h;o[key]=value;if(o.type==='image'&&$('lockAspect').checked){if(key==='w')o.h=oldH*o.w/oldW;if(key==='h')o.w=oldW*o.h/oldH;}refresh();};}
bindProperty('textContent','text');bindProperty('fontFamily','font');bindProperty('fontSize','size',v=>Math.max(4,Math.min(150,Number(v))));bindProperty('color','color');bindProperty('bold','bold');bindProperty('posX','x',v=>Math.max(0,Math.min(pageW,Number(v))));bindProperty('posY','y',v=>Math.max(0,Math.min(pageH,Number(v))));bindProperty('objWidth','w',v=>Math.max(1,Number(v)));bindProperty('objHeight','h',v=>Math.max(1,Number(v)));bindProperty('opacity','opacity',Number);
function remove(){
 const o=current();if(!o)return;snapshot();
 if(o.cover&&o.text){o.text='';selected=null;refresh();return;}
 objects=objects.filter(o=>o.id!==selected);selected=null;refresh();}
$('delete').onclick=remove;$('duplicate').onclick=()=>{const o=current();if(!o)return;snapshot();const copy={...clone(o),id:uid(),x:Math.min(pageW-10,o.x+12),y:Math.min(pageH-10,o.y+12)};objects.push(copy);selected=copy.id;refresh();};
function pastePosition(w,h){
 const paper=$('paper').getBoundingClientRect(),view=$('workspace').getBoundingClientRect();
 const x=(Math.max(paper.left,view.left)+Math.min(paper.right,view.right))/2;
 const y=(Math.max(paper.top,view.top)+Math.min(paper.bottom,view.bottom))/2;
 return {x:Math.max(0,Math.min(pageW-w,(x-paper.left)/zoom-w/2)),y:Math.max(0,Math.min(pageH-h,(y-paper.top)/zoom-h/2))};
}
async function insertImage(file){
 if(!pdf){toast('请先打开 PDF');return;}
 const documentAtStart=pdf,pageAtStart=pageNum;
 const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('图片读取失败'));reader.readAsDataURL(file);});
 const img=await imageFrom(data);
 if(pdf!==documentAtStart||pageNum!==pageAtStart){toast('文档或页面已切换，请重新插入图片');return;}
 const factor=Math.min(220/img.width,120/img.height,1),w=img.width*factor,h=img.height*factor;
 snapshot();const o={id:uid(),page:pageNum,type:'image',...pastePosition(w,h),w,h,data,opacity:1};objects.push(o);selected=o.id;setTool('select');refresh();toast('图片已插入，可拖动并缩放');
}
$('imageInput').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{await insertImage(file);}catch(err){fail(err);}finally{e.target.value='';}};
document.addEventListener('paste',async e=>{
 if(e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;
 const clipboard=e.clipboardData;if(!clipboard)return;
 const imageFiles=Array.from(clipboard.items||[]).filter(item=>item.kind==='file'&&/^image\/(png|jpeg|webp)$/.test(item.type)).map(item=>item.getAsFile()).filter(Boolean);
 const text=clipboard.getData('text/plain').replace(/\r\n?/g,'\n');
 if(!imageFiles.length&&!text.trim())return;
 e.preventDefault();if(!pdf){toast('请先打开 PDF，再粘贴图片或文字');return;}
 try{
 if(imageFiles.length){for(const file of imageFiles)await insertImage(file);return;}
 const o={id:uid(),page:pageNum,type:'text',text,font:'song',size:12,color:'#000000',bold:false,opacity:1};Object.assign(o,measure(o));Object.assign(o,pastePosition(o.w,o.h));snapshot();objects.push(o);selected=o.id;setTool('select');refresh();toast('文字已粘贴，可拖动或在右侧修改');
 }catch(err){fail(err);}
});
function imageFrom(data){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('图片无法读取，请使用 PNG 或 JPG'));img.src=data;});}
function download(blob,name){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
function bytesToBase64(bytes){let text='';for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(text);}
$('saveProject').onclick=()=>{document.activeElement.blur();if(!source)return toast('请先打开 PDF');download(new Blob([JSON.stringify({format:'zhijian-pdf',version:1,name:fileName,pdf:bytesToBase64(source),objects})],{type:'application/json'}),fileName.replace(/\.pdf$/i,'')+'.草稿.json');toast('草稿已保存，包含原 PDF 和所有编辑对象');};
$('loadProject').onclick=()=>$('projectInput').click();$('projectInput').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const data=JSON.parse(await f.text());if(data.format!=='zhijian-pdf'||data.version!==1||!Array.isArray(data.objects))throw Error('不是有效的 PDF 编辑器草稿');const valid=data.objects.every(o=>['text','image','whiteout'].includes(o.type)&&[o.x,o.y,o.w,o.h,o.page,o.opacity].every(Number.isFinite)&&(o.type!=='image'||/^data:image\/(png|jpeg|webp);base64,/.test(o.data))&&(o.type!=='text'||typeof o.text==='string'&&fonts[o.font]&&Number.isFinite(o.size)));if(!valid)throw Error('草稿对象数据无效');await loadPDF(Uint8Array.from(atob(data.pdf),c=>c.charCodeAt(0)),data.name);objects=data.objects;refresh();toast('草稿已恢复');}catch(err){fail(err);}e.target.value='';};
let exportDirectory=null;
async function saveExport(bytes,directory){
 const original=fileName.toLowerCase().endsWith('.pdf')?fileName:fileName+'.pdf';
 if(!directory){download(new Blob([bytes],{type:'application/pdf'}),original);return original;}
 const stem=original.slice(0,-4),extension=original.slice(-4);
 for(let suffix=0;;suffix++){
  const name=suffix?`${stem}_${suffix}${extension}`:original;
  let exists=false;
  try{await directory.getFileHandle(name);exists=true;}catch(e){if(e.name==='TypeMismatchError')exists=true;else if(e.name!=='NotFoundError')throw e;}
  if(exists)continue;
  const handle=await directory.getFileHandle(name,{create:true});
  const writable=await handle.createWritable();
  try{await writable.write(bytes);await writable.close();}catch(e){try{await writable.abort();}catch{}throw e;}
  return name;
 }
}
async function cleanSource(list){
 const regions={};
 for(const o of list){
  if(o.type!=='whiteout'&&!o.cover)continue;
  // Keep the text cut inside its line to spare neighbouring glyphs.
  const inset=o.cover?o.h*.25:0;
  (regions[o.page]??=[]).push([o.x,o.y+inset,o.w,o.h-2*inset]);
 }
 if(!Object.keys(regions).length)return source.slice();
 if(location.origin==='https://editor.invalid'){
  const {redact}=await import('./redact.js');
  return redact(source,regions);
 }
 const prefix=new TextEncoder().encode(JSON.stringify(regions));
 const response=await fetch('/redact',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Region-Length':String(prefix.length)},body:new Blob([prefix,source])});
 if(!response.ok)throw Error('原文移除失败，已停止导出。请重启本机编辑器服务并检查 PDF。');
 return response.arrayBuffer();
}
async function exportPDF(){
 document.activeElement.blur();if(!source)return toast('请先打开 PDF');
 if(typeof window.showDirectoryPicker==='function'&&!exportDirectory){try{exportDirectory=await window.showDirectoryPicker({mode:'readwrite',id:'pdf-export'});}catch(e){if(e.name!=='AbortError')fail(e);return;}}
 $('export').disabled=true;$('status').textContent='正在导出，请稍候…';
 try{await document.fonts.ready;const list=clone(objects);const doc=await PDFLib.PDFDocument.load(await cleanSource(list));const pages=doc.getPages();
 for(const o of list){const p=pages[o.page-1];if(!p)continue;const height=p.getHeight();
 if(o.type==='whiteout'){p.drawRectangle({x:o.x,y:height-o.y-o.h,width:o.w,height:o.h,color:PDFLib.rgb(1,1,1)});continue;}
 if(o.type==='text'&&o.cover)p.drawRectangle({x:o.x,y:height-o.y-o.h,width:o.w,height:o.h,color:PDFLib.rgb(1,1,1),opacity:o.opacity});
 if(o.type==="text"&&!o.text)continue;
 let data,w=o.w,h=o.h;if(o.type==='text'){const m=measure(o);w=m.w;h=m.h;const scale=4,canvas=document.createElement('canvas');canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale);const ctx=canvas.getContext('2d');ctx.scale(scale,scale);ctx.font=`${o.bold?'bold ':''}${o.size}px ${fonts[o.font]}`;ctx.fillStyle=o.color;ctx.textBaseline='top';o.text.split('\n').forEach((line,i)=>ctx.fillText(line,0,i*o.size*1.35));data=canvas.toDataURL('image/png');}
 else{const img=await imageFrom(o.data);const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;canvas.getContext('2d').drawImage(img,0,0);data=canvas.toDataURL('image/png');}
 const image=await doc.embedPng(data);p.drawImage(image,{x:o.x,y:height-o.y-h,width:w,height:h,opacity:o.opacity});}
 const savedName=await saveExport(await doc.save(),exportDirectory);toast(exportDirectory?`已保存：${savedName}`:'已下载；重名处理由浏览器决定');$('status').textContent=`导出完成：${savedName} · 可继续编辑`;
 }catch(e){fail(e);}finally{$('export').disabled=false;}
}
$('export').onclick=exportPDF;$('open').onclick=$('emptyOpen').onclick=()=>$('pdfInput').click();$('pdfInput').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{await loadPDF(await f.arrayBuffer(),f.name);}catch(err){fail(err);}e.target.value='';};
$('image').onclick=()=>pdf?$('imageInput').click():toast('请先打开 PDF');document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));$('undo').onclick=undo;$('redo').onclick=redo;$('fit').onclick=()=>fit().catch(fail);$('zoomIn').onclick=()=>{zoom=Math.min(3,zoom+.1);renderPage().catch(fail);};$('zoomOut').onclick=()=>{zoom=Math.max(.25,zoom-.1);renderPage().catch(fail);};
document.addEventListener('keydown',e=>{const editing=/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);if(editing)return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();redo();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();$('saveProject').click();}else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();remove();}else if(e.key==='Escape'){selected=null;setTool('select');refresh();}else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)&&current()){e.preventDefault();snapshot();const o=current(),step=e.shiftKey?10:1;if(e.key==='ArrowLeft')o.x=Math.max(0,o.x-step);if(e.key==='ArrowRight')o.x=Math.min(pageW-o.w,o.x+step);if(e.key==='ArrowUp')o.y=Math.max(0,o.y-step);if(e.key==='ArrowDown')o.y=Math.min(pageH-o.h,o.y+step);refresh();}else if(!e.ctrlKey&&!e.metaKey){if(e.key.toLowerCase()==='v')setTool('select');if(e.key.toLowerCase()==='t')setTool('text');if(e.key.toLowerCase()==='i')$('image').click();}});
$('workspace').ondragover=e=>{e.preventDefault();};$('workspace').ondrop=async e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(!f)return;try{if(f.name.toLowerCase().endsWith('.pdf'))await loadPDF(await f.arrayBuffer(),f.name);else if(f.type.startsWith('image/')){const transfer=new DataTransfer();transfer.items.add(f);$('imageInput').files=transfer.files;$('imageInput').dispatchEvent(new Event('change'));}}catch(err){fail(err);}};
window.addEventListener('beforeunload',e=>{if(objects.length){e.preventDefault();e.returnValue='';}});
updateHistory();setTool('select');
if(location.protocol==='file:')toast('建议双击“PDFEditor.exe”运行，然后选择需要编辑的 PDF');
