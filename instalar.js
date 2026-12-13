'use strict';
/* Mostra como instalar o app conforme o celular e o navegador. */
(()=>{
  const caixa=document.getElementById('instalar'),texto=document.getElementById('instalar-texto'),botao=document.getElementById('instalar-botao');
  const ua=navigator.userAgent||'',instalado=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  const fechado=()=>{try{return sessionStorage.getItem('ev-instalar-fechado')==='1';}catch{return false;}};
  document.getElementById('instalar-fechar').onclick=()=>{caixa.hidden=true;try{sessionStorage.setItem('ev-instalar-fechado','1');}catch{}};
  if(instalado||fechado())return;
  const ios=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
  const dentroDeApp=/Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly|BytedanceWebview/i.test(ua);
  const mostrar=h=>{texto.innerHTML=h;caixa.hidden=false;};
  if(dentroDeApp){mostrar(ios?'<strong>Para instalar o app:</strong> toque em <b>⋯</b> no canto da tela e escolha <b>Abrir no navegador</b>.':'<strong>Para instalar o app:</strong> toque em <b>⋮</b> no canto da tela e escolha <b>Abrir no Chrome</b>.');return;}
  if(ios){mostrar('<strong>Instale o app:</strong> toque em <b>Compartilhar</b> <span aria-hidden="true">⬆︎</span> e depois em <b>Adicionar à Tela de Início</b>.');return;}
  let pedido=null;
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();pedido=e;botao.hidden=false;mostrar('<strong>Instale o app da Espaço Verde</strong> e compre direto da tela inicial.');});
  botao.onclick=async()=>{if(!pedido)return;pedido.prompt();const r=await pedido.userChoice;pedido=null;botao.hidden=true;if(r.outcome==='accepted')caixa.hidden=true;};
  addEventListener('appinstalled',()=>{caixa.hidden=true;});
})();
