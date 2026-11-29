/* Device-size preview frame only. No state serialization or API access. */
(function(){
 'use strict';
 const frame=document.querySelector('#deviceFrame'),s=MinnaPrototypeModel.parse(location.search);
 if(s.page==='search'){s.page='room';s.activity='sample-01';s.viewer='host';s.roomTab='menu';}
 const url='index.html'+MinnaPrototypeModel.serialize(s);frame.src=url;document.querySelector('#deviceDirect').href=url;
 document.querySelectorAll('[data-device]').forEach(button=>button.addEventListener('click',()=>{const width=button.dataset.device==='1440'?1440:390;frame.width=String(width);document.querySelector('#deviceStatus').textContent=width+'px · 同じ原型の状態を保持';document.querySelectorAll('[data-device]').forEach(x=>x.setAttribute('aria-pressed',String(x===button)));}));
})();
