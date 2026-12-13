'use strict';
/* Aviso discreto de instalação, no estilo do Android: aparece embaixo, fica alguns segundos e some. */
(()=>{
  const caixa=document.getElementById('instalar'),texto=document.getElementById('instalar-texto'),botao=document.getElementById('instalar-botao');
  if(!caixa)return;
  const ua=navigator.userAgent||'',instalado=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  const CHAVE='ev-instalar-visto',INTERVALO=2*24*60*60*1000;
  const vistoRecente=()=>{try{return Date.now()-Number(localStorage.getItem(CHAVE)||0)<INTERVALO;}catch{return false;}};
  const marcarVisto=()=>{try{localStorage.setItem(CHAVE,String(Date.now()));}catch{}};
  let timer=null;
  const esconder=()=>{clearTimeout(timer);caixa.classList.remove('visivel');setTimeout(()=>{caixa.hidden=true;},400);};
  document.getElementById('instalar-fechar').onclick=()=>{marcarVisto();esconder();};
  if(instalado)return;
  const ios=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
  const dentroDeApp=/Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly|BytedanceWebview/i.test(ua);
  if(!caixa.querySelector('.instalar-icone'))caixa.insertAdjacentHTML('afterbegin','<img class="instalar-icone" src="icone-192.png" alt="">');
  const mostrar=(h,segundos)=>{texto.innerHTML=h;caixa.hidden=false;requestAnimationFrame(()=>requestAnimationFrame(()=>caixa.classList.add('visivel')));marcarVisto();clearTimeout(timer);timer=setTimeout(esconder,segundos*1000);};
  const compartilhar='<svg class="ic-compartilhar" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg>';
  if(dentroDeApp){setTimeout(()=>mostrar(ios?'<strong>Abra no navegador para instalar</strong><span>Toque em ⋯ e em Abrir no navegador</span>':'<strong>Abra no Chrome para instalar</strong><span>Toque em ⋮ e em Abrir no Chrome</span>',15),1500);return;}
  if(ios){if(vistoRecente())return;setTimeout(()=>mostrar('<strong>Instale o app Espaço Verde</strong><span>Toque em '+compartilhar+' e em Adicionar à Tela de Início</span>',10),2000);return;}
  let pedido=null;
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();pedido=e;if(vistoRecente())return;botao.hidden=false;setTimeout(()=>mostrar('<strong>Instale o app Espaço Verde</strong><span>Compre direto da tela inicial</span>',10),2000);});
  botao.onclick=async()=>{if(!pedido)return;clearTimeout(timer);pedido.prompt();const r=await pedido.userChoice;pedido=null;botao.hidden=true;esconder();};
  addEventListener('appinstalled',esconder);
})();
