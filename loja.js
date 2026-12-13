'use strict';
const $=id=>document.getElementById(id),main=$('conteudo'),dinheiro=v=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v/100),html=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x])),normal=v=>String(v||'').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu,'');
const categorias=['Todos','Ofertas','Preços reduzidos','Orquídeas','Flores','Plantas','Suculentas','Vasos','Jardim'];
const icones={busca:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>',planta:'<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 49V19M32 28C18 28 13 19 14 11c12 0 19 6 18 17Zm0 8c14 0 21-9 20-17-12 0-21 6-20 17ZM22 49h20l-3 9H25Z"/></svg>'};
let consultandoPedidos=false,lojaConfig={taxaEntrega:null,clube:{ativo:false}},campanhas=[],produtos=[],pagina='inicio',categoria='Todos',busca='',timer,ocupado=false,pendente=null,atualizandoCatalogo=false,ultimoCatalogo=0;
function recuperar(k,d){try{return JSON.parse(localStorage.getItem(k)||'null')??d;}catch{return d;}}
function salvar(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch{}}
let carrinho=recuperar('ev-loja-carrinho',{}),historico=recuperar('ev-loja-pedidos',[]);pendente=recuperar('ev-loja-pendente',null);
if(!carrinho||typeof carrinho!=='object'||Array.isArray(carrinho))carrinho={};if(!Array.isArray(historico))historico=[];
const statusNome={recebido:'Pedido recebido',confirmado:'Confirmado pela loja',concluido:'Concluído',cancelado:'Cancelado'};
const pagamentoNome={pix:'Pix (simulação)',credito:'Cartão (simulação)',retirada:'Na retirada (simulação)'};
const entregaNome={retirada:'Retirar na loja',entrega:'Entrega (simulação)'};
function aleatorio(n){const b=new Uint8Array(n);crypto.getRandomValues(b);return [...b].map(x=>x.toString(16).padStart(2,'0')).join('');}
function uuid(){const s=aleatorio(16);return s.slice(0,8)+'-'+s.slice(8,12)+'-4'+s.slice(13,16)+'-a'+s.slice(17,20)+'-'+s.slice(20);}
/* PRÉVIA: simula o servidor da loja dentro do próprio celular. Nada é enviado para a loja. */
const PREVIA_PEDIDOS='ev-previa-pedidos';
function previaLer(){try{return JSON.parse(localStorage.getItem(PREVIA_PEDIDOS))||[];}catch{return[];}}
function previaGravar(l){try{localStorage.setItem(PREVIA_PEDIDOS,JSON.stringify(l));}catch{}}
async function previaHash(t){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');}
function previaErro(m){const e=new Error(m);e.status=422;throw e;}
function previaPublico(p){const{chaveHash,operacao,...r}=p;
  if(!r.prontoEm&&['recebido','confirmado'].includes(r.situacao)&&(r.pagamentoStatus==='pago'||r.pagamentoStatus==='na_loja')&&Date.now()-Date.parse(r.data)>60000)r.prontoEm=new Date(Date.parse(r.data)+60000).toISOString();
  return r;}
function horaMalucaRestante(clube = lojaConfig.clube) {
  const campanha = clube?.horaMaluca;
  if (!clube?.ativo || !campanha) return 0;
  const chave = 'ev-previa-hora-maluca-' + campanha.id;
  let inicio = recuperar(chave, null);
  if (inicio === null) {
    inicio = Date.now();
    salvar(chave, inicio);
  }
  return Math.max(0, inicio + campanha.duracaoMinutos * 60000 - Date.now());
}
function tempoDaOferta(restante) {
  const segundos = Math.ceil(restante / 1000);
  return [Math.floor(segundos / 60), segundos % 60].map(valor => String(valor).padStart(2, '0')).join(':');
}
function lancamentoRestante(clube = lojaConfig.clube) {
  const l = clube?.lancamento;
  if (!clube?.ativo || !l) return 0;
  let inicio = recuperar('ev-previa-lancamento-inicio', null);
  if (inicio === null) { inicio = Date.now(); salvar('ev-previa-lancamento-inicio', inicio); }
  return Math.max(0, inicio + l.diasEmDobro * 86400000 - Date.now());
}
function tempoLancamento(ms) {
  const m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), min = m % 60;
  return (d ? d + (d === 1 ? ' dia ' : ' dias ') : '') + String(h).padStart(2, '0') + 'h ' + String(min).padStart(2, '0') + 'min';
}
function bonusResgatado() { return recuperar('ev-previa-boas-vindas', false) === true; }
function primeiraCompraFeita() { return previaLer().some(p => (p.pontosCreditados || 0) > 0); }
function bonusLiberado() { return bonusResgatado() && primeiraCompraFeita(); }
function valorDosPontos(pts) { const l = lojaConfig.clube?.lancamento || {}; return l.referenciaPontos ? Math.floor(pts * l.referenciaCentavos / l.referenciaPontos) : 0; }
function pontosPrevistos(linhas) {
  const clube = lojaConfig.clube;
  if (!clube?.ativo) return 0;
  const horaMaluca = horaMalucaRestante() > 0;
  const lancamento = lancamentoRestante() > 0 ? (clube.lancamento?.multiplicador || 1) : 1;
  const total = linhas.reduce((soma, linha) => soma + linha.valor * Math.max(lancamento,
    horaMaluca && linha.produto === clube.horaMaluca?.produto ? clube.horaMaluca.multiplicador : 1), 0);
  return Math.floor(total * clube.pontos / clube.baseCentavos);
}
function pontosDoProduto(p) {
  return pontosPrevistos([{ produto: p.id, valor: p.preco }]);
}
function painelClube() {
  const clube = lojaConfig.clube;
  if (!clube?.ativo) return '';
  const l = clube.lancamento || {}, saldo = saldoDoClube(), meta = l.metaPontos || 0;
  const pct = meta ? Math.min(100, Math.round(saldo * 100 / meta)) : 0, falta = Math.max(0, meta - saldo);
  return `<section class="clube clube-lanc" id="clube-espaco-verde" aria-labelledby="titulo-clube">
    <div class="clube-lanc-topo"><h2 id="titulo-clube">Clube Espaço Verde</h2><strong>${saldo} pts</strong></div>
    ${meta ? `<div class="clube-barra" role="progressbar" aria-valuemin="0" aria-valuemax="${meta}" aria-valuenow="${Math.min(saldo, meta)}"><i style="width:${pct}%"></i></div>
    <p class="clube-meta">${falta ? `Faltam <b>${falta} pontos</b> para ganhar <b>${dinheiro(l.metaDescontoCentavos)} de desconto</b>` : `<b>Você já pode trocar seus pontos por ${dinheiro(l.metaDescontoCentavos)} de desconto!</b>`}</p>` : ''}
    <div class="clube-passos"><div><b>1</b>Compre na loja ou no app</div><div><b>2</b>Ganhe ${clube.pontos} ponto por real</div><div><b>3</b>${l.referenciaPontos ? `${l.referenciaPontos} pts = ${dinheiro(l.referenciaCentavos)} de desconto` : 'Troque por desconto'}</div></div>
    <p class="clube-demo-nota">Prévia de teste: saldo guardado só neste aparelho.</p>
  </section>`;
}
function heroLancamento() {
  const clube = lojaConfig.clube, l = clube?.lancamento;
  if (!clube?.ativo || !l) return '';
  const restante = lancamentoRestante(), resgatado = bonusResgatado();
  return `<section class="lanc-hero" aria-labelledby="titulo-lancamento">
    <img class="lanc-foto" src="buque.jpg" alt="" fetchpriority="high">
    <span class="lanc-selo">NOVIDADE · LANÇAMENTO</span>
    <div class="lanc-conteudo">
      <p class="lanc-pre">CHEGOU O APP DA ESPAÇO VERDE</p>
      <h1 id="titulo-lancamento">Compre flores e junte pontos a cada compra</h1>
      <div class="lanc-bonus"><div class="lanc-num">${l.bonusBoasVindas}<small>PONTOS</small></div><p>de <b>presente</b>${l.referenciaPontos ? ` (${dinheiro(valorDosPontos(l.bonusBoasVindas))})` : ''} na sua <b>primeira compra</b> pelo app.${restante ? ` E na semana de lançamento, <b>todas as compras valem pontos em dobro.</b>` : ''}</p></div>
      <button type="button" class="lanc-cta" data-boas-vindas="1"${resgatado ? ' disabled' : ''}>${resgatado ? (primeiraCompraFeita() ? '✓ Seus ' + l.bonusBoasVindas + ' pontos já estão no Clube' : '✓ Presente ativado: entra na 1ª compra') : 'Quero meus ' + l.bonusBoasVindas + ' pontos'}</button>
      ${restante ? `<p class="lanc-prazo">Pontos em dobro terminam em <b id="tempo-lancamento" role="timer">${tempoLancamento(restante)}</b></p>` : ''}
    </div>
  </section>`;
}
function cartaoOfertaLancamento(p) {
  const desc = Math.round((p.precoNormal - p.preco) * 100 / p.precoNormal), pts = pontosDoProduto(p), dobro = lancamentoRestante() > 0;
  return `<article class="lanc-card">
    <button type="button" class="lanc-card-foto" data-detalhe="${html(p.id)}" aria-label="Ver ${html(p.nome)}">${p.imagem ? `<img src="${html(p.imagem)}" alt="" loading="lazy">` : ''}<span class="lanc-desc">-${desc}%</span>${pts ? `<span class="lanc-pts">★ +${pts} pts${dobro ? ' em dobro' : ''}</span>` : ''}</button>
    <div class="lanc-card-info"><button type="button" class="lanc-card-nome" data-detalhe="${html(p.id)}">${html(p.nome)}</button>
      <div class="lanc-precos"><del>${dinheiro(p.precoNormal)}</del><strong>${dinheiro(p.preco)}</strong></div>
      <p class="lanc-eco">Economize ${dinheiro(p.precoNormal - p.preco)}</p>
      <button type="button" class="lanc-add" data-add="${html(p.id)}">Adicionar ao carrinho</button></div>
  </article>`;
}
function saldoDoClube() {
  return previaLer().reduce((total, pedido) => total + (pedido.pontosCreditados || 0), 0) + (bonusLiberado() ? (lojaConfig.clube?.lancamento?.bonusBoasVindas || 0) : 0);
}
function atualizarAtalhoDoClube() {
  const atalho = $('topo-clube');
  atalho.hidden = !lojaConfig.clube?.ativo;
  $('topo-clube-saldo').textContent = saldoDoClube() + ' pts';
}
function cartaoHoraMaluca() {
  const restante = horaMalucaRestante();
  if (!restante) return '';
  const item = produto(lojaConfig.clube.horaMaluca.produto);
  if (!item) return '';
  const desconto = Math.floor((item.precoNormal - item.preco) * 100 / item.precoNormal);
  return `<section class="hora-maluca" aria-labelledby="titulo-hora-maluca">
    <div class="hora-maluca-foto"><img src="${html(item.imagem)}" alt="" fetchpriority="high"></div>
    <div class="hora-maluca-etiquetas"><span>Hora Maluca</span><strong>${desconto}% OFF</strong></div>
    <div class="hora-maluca-conteudo">
      <h1 id="titulo-hora-maluca">${html(item.nome)}</h1>
      <p class="hora-maluca-preco"><del>${dinheiro(item.precoNormal)}</del><strong>${dinheiro(item.preco)}</strong></p>
      <p class="hora-maluca-pontos"><strong>2× pontos</strong> no Clube Espaço Verde</p>
      <button type="button" data-detalhe="${html(item.id)}">Quero minha orquídea</button>
      <p class="hora-maluca-prazo">Oferta de teste termina em <strong id="tempo-hora-maluca" role="timer" aria-label="Tempo restante da oferta">${tempoDaOferta(restante)}</strong></p>
    </div>
  </section>`;
}
let previaCatalogo=null;
async function api(rota,d){
  if(rota==='catalogo'){
    if(!previaCatalogo){const r=await fetch('catalogo.json',{cache:'no-store'});if(!r.ok)throw new Error('Não foi possível carregar o catálogo de teste.');previaCatalogo=await r.json();}
    const clube = previaCatalogo.configuracao.clube;
    if (!horaMalucaRestante(clube)) return previaCatalogo;
    const campanha = clube.horaMaluca;
    const produtos = previaCatalogo.produtos.map(item => item.id === campanha.produto ? {...item, preco: campanha.preco} : item);
    return {...previaCatalogo, produtos};
  }
  const lista=previaLer();
  if(rota==='pedidos'){
    const ant=lista.find(p=>p.operacao===d.operacao);if(ant)return previaPublico(ant);
    const cat=(await api('catalogo')),taxa=d.entrega==='entrega'?cat.configuracao.taxaEntrega:0;
    if(d.entrega==='entrega'&&taxa==null)previaErro('Taxa de entrega ainda não configurada.');
    if(d.entrega==='entrega'&&d.pagamento==='retirada')previaErro('Entrega exige pagamento online.');
    if(!Array.isArray(d.linhas)||!d.linhas.length)previaErro('Carrinho vazio.');
    const linhas=d.linhas.map(x=>{const p=cat.produtos.find(y=>y.id===x.produto);if(!p)previaErro('Produto indisponível.');if(p.preco!==x.preco)previaErro('O preço de '+p.nome+' mudou. Atualize seu carrinho.');return{produto:p.id,nome:p.nome,quantidade:x.quantidade,valor:p.preco*x.quantidade};});
    const valorProdutos=linhas.reduce((n,l)=>n+l.valor,0),valor=valorProdutos+taxa;if(d.total!==valor)previaErro('O total mudou. Confira produtos e entrega antes de pagar.');
    const n=lista.length+1,p={id:'WEB-'+String(n).padStart(4,'0'),codigo:aleatorio(4).toUpperCase(),nomeTeste:d.nomeTeste||'Cliente de teste',data:new Date().toISOString(),situacao:'recebido',entrega:d.entrega,pagamento:d.pagamento,pagamentoStatus:d.pagamento==='retirada'?'na_loja':'pendente',prontoEm:null,valor,valorProdutos,taxaEntrega:taxa,...(d.entrega==='entrega'?{enderecoTeste:'Rua das Flores, 100 · Bairro Exemplo'}:{}),venda:null,linhas,simulacao:true,operacao:d.operacao,chaveHash:await previaHash(d.chave)};
    p.pontosPrevistos=d.clube?pontosPrevistos(linhas):0;
    lista.push(p);previaGravar(lista);return previaPublico(p);}
  const achar=async(id,chave)=>{const h=await previaHash(chave||''),p=lista.find(x=>x.id===id&&x.chaveHash===h);if(!p)previaErro('Pedido não encontrado.');return p;};
  if(rota==='pedidos/pagar-teste'){const p=await achar(d.id,d.chave);if(p.pagamentoStatus!=='pago'){if(d.decisao==='aprovado'){p.pagamentoStatus='pago';p.situacao='confirmado';p.pontosCreditados=p.pontosPrevistos||0;p.pagoEm=new Date().toISOString();}else p.pagamentoStatus='recusado';previaGravar(lista);}return previaPublico(p);}
  if(rota==='pedidos/consultar')return previaPublico(await achar(d.id,d.chave));
  if(rota==='pedidos/consultar-lote'){const pedidos=[],falhas=[];for(const x of d.pedidos||[]){try{pedidos.push(previaPublico(await achar(x.id,x.chave)));}catch{falhas.push(x.id);}}return{pedidos,falhas};}
  previaErro('Função indisponível na prévia.');}

function avisar(t,erro=false){clearTimeout(timer);const b=$('mensagem');b.textContent=t;b.classList.toggle('erro',erro);b.hidden=false;timer=setTimeout(()=>b.hidden=true,3600);}
function produto(id){return produtos.find(p=>p.id===id);}
function itens(){return Object.entries(carrinho).map(([id,q])=>({p:produto(id),q:Number(q)})).filter(x=>x.p&&Number.isSafeInteger(x.q)&&x.q>0&&x.q<=50);}
function atualizarBadge(){const n=itens().reduce((a,x)=>a+x.q,0);for(const id of ['badge-topo','badge-nav']){$(id).hidden=!n;$(id).textContent=String(n);}}
function total(){return itens().reduce((a,x)=>a+x.p.preco*x.q,0);}
function mudarQuantidade(id,delta){if(pendente){avisar('Confirme ou consulte o pedido pendente antes de mudar o carrinho.',true);return;}const p=produto(id);if(!p)return;const atual=Number(carrinho[id])||0,novo=Math.max(0,Math.min(50,atual+delta));if(novo)carrinho[id]=novo;else delete carrinho[id];salvar('ev-loja-carrinho',carrinho);atualizarBadge();if(pagina==='carrinho')mostrar();else if(delta>0)avisar(p.nome+' adicionado ao carrinho.');}
function foto(p){return p.imagem?`<img src="${html(p.imagem)}" alt="${html(p.nome)}" loading="lazy">${p.ilustrativa?'<span class="ilustrativa">Foto ilustrativa</span>':''}`:`<div class="foto-vazia"><div>${icones.planta}<span>Foto em breve</span></div></div>`;}
function cartao(p){return `<article class="produto"><button class="foto-produto" type="button" data-detalhe="${html(p.id)}" aria-label="Ver ${html(p.nome)}">${foto(p)}${p.preco<p.precoNormal?'<span class="marca-oferta">'+(p.tipo==='rebaixa'?'PREÇO REDUZIDO':'OFERTA')+'</span>':''}</button><div class="produto-corpo"><span class="produto-cat">${html(p.categoria)}</span><button type="button" class="produto-nome" data-detalhe="${html(p.id)}">${html(p.nome)}</button><div class="produto-preco"><div class="preco">${p.preco<p.precoNormal?`<del>${dinheiro(p.precoNormal)}</del>`:''}<strong>${dinheiro(p.preco)}</strong></div><button class="adicionar" type="button" data-add="${html(p.id)}" aria-label="Adicionar ${html(p.nome)}">+</button></div></div></article>`;}
function grade(ps,classe=""){return ps.length?`<div class="produtos ${classe}">${ps.map(cartao).join('')}</div>`:'<div class="vazio"><h2>Nada por aqui ainda</h2><p>Experimente outra categoria ou busca.</p></div>';}
function chips(){return `<div class="categorias" aria-label="Categorias">${categorias.map(c=>`<button class="categoria" type="button" data-categoria="${html(c)}" aria-pressed="${categoria===c}">${html(c)}</button>`).join('')}</div>`;}
function campoBusca(){return `<label class="busca" aria-label="Buscar flores e plantas">${icones.busca}<input id="busca-produto" type="search" placeholder="O que você está procurando?" value="${html(busca)}" autocomplete="off"></label>`;}
function campanhasLoja(){return '<div class="campanhas-faixa" aria-label="Campanhas da loja">'+campanhas.map(c=>{const p=produto(c.produto);if(!p)return '';return `<article class="campanha-card" data-estilo="${html(c.estilo)}"><div class="campanha-foto">${p.imagem?`<img src="${html(p.imagem)}" alt="${html(p.nome)}">`:'<div class="campanha-sem-foto">✿</div>'}${p.ilustrativa?'<small>Foto ilustrativa</small>':''}</div><div class="campanha-conteudo"><span class="campanha-rotulo">${html(c.rotulo)}</span><h2>${html(p.nome)}</h2><p>${html(c.frase)}</p><div class="campanha-preco">${p.preco<p.precoNormal?`<del>${dinheiro(p.precoNormal)}</del>`: ''}${dinheiro(p.preco)}</div><button type="button" class="campanha-cta" data-detalhe="${html(p.id)}">Ver produto →</button></div></article>`;}).join('')+'</div>'+(campanhas.length>1?'<p class="campanha-deslize">Deslize para ver os outros destaques →</p>':'');}
function home(){const destaqueHoraMaluca=cartaoHoraMaluca();const emOferta=produtos.filter(p=>p.preco<p.precoNormal&&p.tipo!=='rebaixa'),rebaixados=produtos.filter(p=>p.preco<p.precoNormal&&p.tipo==='rebaixa'),destaques=[...produtos].sort((a,b)=>Number(Boolean(b.imagem))-Number(Boolean(a.imagem))).slice(0,8);main.innerHTML=`${heroLancamento()}${destaqueHoraMaluca}${campoBusca()}${painelClube()}<section class="secao"><div class="secao-titulo"><h2>Encontre sua planta</h2></div>${chips()}</section>${emOferta.length?`<section class="secao"><div class="secao-titulo"><h2>Ofertas de lançamento</h2><button type="button" data-categoria="Ofertas">Ver todas</button></div><div class="lanc-trilho">${emOferta.slice(0,6).map(cartaoOfertaLancamento).join('')}</div></section>`:''}${rebaixados.length?`<section class="secao"><div class="secao-titulo"><h2>Preços reduzidos</h2><button type="button" data-categoria="Preços reduzidos">Ver todos</button></div>${grade(rebaixados.slice(0,4),rebaixados.length===1?"oferta-unica":"")}</section>`:''}<section class="secao"><div class="secao-titulo"><h2>Escolhas especiais</h2><button type="button" data-categoria="Todos">Ver catálogo</button></div>${grade(destaques)}</section><section class="secao"><div class="secao-titulo"><h2>Dica da semana</h2></div><div class="dica"><img src="orquidea.jpg" alt="Orquídea branca"><div><span class="rotulo">Cuidado com carinho</span><h3>Cuide das suas orquídeas</h3><p>Prefira um local iluminado sem sol forte direto e observe o substrato antes de regar.</p></div></div></section>`;vincularBusca();}
function resultados(){const q=normal(busca),ps=produtos.filter(p=>(categoria==='Todos'||(categoria==='Ofertas'?p.preco<p.precoNormal&&p.tipo!=='rebaixa':categoria==='Preços reduzidos'?p.preco<p.precoNormal&&p.tipo==='rebaixa':p.categoria===categoria))&&(!q||normal(p.nome+' '+p.categoria).includes(q)));$('resultados-busca').innerHTML=`<p class="subtitulo">${ps.length} ${ps.length===1?'produto encontrado':'produtos encontrados'}</p>${grade(ps)}`;}
function vincularBusca(){$('busca-produto')?.addEventListener('input',e=>{busca=e.target.value;if(pagina==='inicio'){pagina='buscar';categoria='Todos';mostrar(false);$('busca-produto').focus();$('busca-produto').setSelectionRange?.(busca.length,busca.length);}else resultados();});}
function pesquisar(){main.innerHTML=`<h1 class="pagina-titulo">Explore nossa loja</h1>${campoBusca()}${chips()}<div id="resultados-busca"></div>`;vincularBusca();resultados();}
function carrinhoTela(){if(pendente){main.innerHTML=`<h1 class="pagina-titulo">Pedido aguardando confirmação</h1><p class="subtitulo">A loja ainda não confirmou a resposta. Retome o mesmo pedido para evitar duplicidade.</p><button type="button" class="principal" id="retomar-pedido">Retomar pedido</button>`;$('retomar-pedido').onclick=()=>ir('checkout');return;}const xs=itens();main.innerHTML=`<h1 class="pagina-titulo">Seu carrinho</h1><p class="subtitulo">Confira suas escolhas antes de enviar o pedido.</p>${xs.length?xs.map(({p,q})=>`<div class="cart-item">${p.imagem?`<img src="${html(p.imagem)}" alt="">`:`<div class="mini">${icones.planta}</div>`}<div><h3>${html(p.nome)}</h3><p>${dinheiro(p.preco*q)}</p></div><div class="qtd"><button type="button" data-sub="${html(p.id)}" aria-label="Diminuir quantidade">−</button><span>${q}</span><button type="button" data-add="${html(p.id)}" aria-label="Aumentar quantidade">+</button></div></div>`).join('')+`<section class="resumo"><div class="total"><span>Total dos produtos</span><strong>${dinheiro(total())}</strong></div><button type="button" class="principal" id="continuar">${pendente?'Retomar pedido':'Continuar para pedido'}</button><p class="nota-demo">Demonstração: nenhum valor será cobrado.</p></section>`:'<div class="vazio"><h2>Seu carrinho está vazio</h2><p>Encontre flores, plantas e presentes no catálogo.</p><button class="principal" type="button" data-categoria="Todos">Explorar produtos</button></div>'}`;$('continuar')?.addEventListener('click',()=>ir('checkout'));}
function salvarPedidoLocal(r,chave){historico=[{...r,chave},...historico.filter(x=>x.id!==r.id)].slice(0,30);salvar('ev-loja-pedidos',historico);}
function checkout(){
 if(!itens().length&&!pendente){ir('carrinho');return;}
 const p=pendente,subtotal=p?p.linhas.reduce((a,l)=>a+l.preco*l.quantidade,0):total(),taxa=lojaConfig.taxaEntrega;
 main.innerHTML=`<h1 class="pagina-titulo">Finalizar pedido</h1><p class="subtitulo">Escolha como deseja comprar.</p><form id="checkout"><section class="etapa"><h2>Nome para separar o pedido</h2><label>Cliente fictício <select name="nomeTeste">${['Cliente de teste','Ana (teste)','Bruno (teste)','Carla (teste)'].map(n=>`<option ${p?.nomeTeste===n?'selected':''}>${html(n)}</option>`).join('')}</select></label><p class="nota-demo">Use somente nomes fictícios durante a demonstração.</p></section><section class="etapa"><h2>Como deseja receber e pagar?</h2><label><input type="radio" name="caminho" value="online-retirada" ${!p||p.entrega==='retirada'&&p.pagamento!=='retirada'?'checked':''}> Pagar no app e retirar na loja</label><label><input type="radio" name="caminho" value="online-entrega" ${p?.entrega==='entrega'?'checked':''} ${taxa===null&&!p?'disabled':''}> Pagar no app e receber em casa</label>${taxa===null&&!p?'<p class="nota-demo">Entrega indisponível até a loja configurar a taxa.</p>':''}<label><input type="radio" name="caminho" value="loja" ${p?.pagamento==='retirada'?'checked':''}> Pedir no app e pagar na loja</label></section><section class="etapa" id="endereco-teste" hidden><h2>Local da entrega de teste</h2><p>Rua das Flores, 100 · Bairro Exemplo</p><p class="nota-demo">Endereço fictício. Não informe endereço real nesta demonstração.</p></section><section class="etapa" id="online-formas"><h2>Pagamento online de teste</h2><label><input type="radio" name="pagamento" value="pix" ${p?.pagamento!=='credito'?'checked':''}> Pix</label><label><input type="radio" name="pagamento" value="credito" ${p?.pagamento==='credito'?'checked':''}> Cartão de crédito</label><p class="nota-demo">Simulador: não informe dados bancários, cartão ou endereço real.</p></section>${lojaConfig.clube?.ativo?`<section class="etapa"><h2>Clube de pontos · teste</h2><label><input type="checkbox" name="clube" checked> Acumular pontos</label><p class="nota-demo">Esta compra pode render <strong>${pontosPrevistos(itens().map(({p,q})=>({produto:p.id,valor:p.preco*q})))} pontos de teste</strong>. O saldo muda ao aprovar o pagamento online simulado.</p></section>`:''}<section class="resumo"><p>Produtos: <strong>${dinheiro(subtotal)}</strong></p><p id="taxa-checkout"></p><div class="total"><span>Total do pedido</span><strong id="total-checkout"></strong></div><p class="erro-form" id="erro-checkout" role="alert"></p><button class="principal" type="submit" id="enviar-checkout"></button></section></form><button class="secundario" type="button" id="voltar-carrinho">Voltar ao carrinho</button>`;
 const f=$('checkout'),atualizar=()=>{const caminho=f.elements.caminho.value,entrega=caminho==='online-entrega',online=caminho!=='loja',frete=p?p.total-subtotal:entrega?taxa||0:0;$('online-formas').hidden=!online;$('endereco-teste').hidden=!entrega;$('taxa-checkout').textContent=entrega?'Taxa de entrega: '+dinheiro(frete):'Retirada na loja: sem taxa';$('total-checkout').textContent=dinheiro(subtotal+frete);$('enviar-checkout').textContent=p?'Retomar pedido':online?'Continuar para pagamento de teste':'Enviar pedido · pagar na loja';};
 if(p){for(const el of f.querySelectorAll('input,select'))el.disabled=true;}$('voltar-carrinho').onclick=()=>ir('carrinho');f.addEventListener('change',atualizar);atualizar();
 f.addEventListener('submit',async e=>{e.preventDefault();if(ocupado)return;const b=e.submitter;b.disabled=true;ocupado=true;$('erro-checkout').textContent='';try{if(!pendente){const d=Object.fromEntries(new FormData(f)),entrega=d.caminho==='online-entrega'?'entrega':'retirada',pagamento=d.caminho==='loja'?'retirada':d.pagamento;pendente={operacao:uuid(),chave:aleatorio(32),entrega,pagamento,nomeTeste:d.nomeTeste,total:subtotal+(entrega==='entrega'?taxa||0:0),...(d.clube?{clube:'EV-CLUBE-TESTE'}:{}),linhas:itens().map(({p,q})=>({produto:p.id,quantidade:q,preco:p.preco}))};salvar('ev-loja-pendente',pendente);}const r=await api('pedidos',pendente),chave=pendente.chave;salvarPedidoLocal(r,chave);pendente=null;salvar('ev-loja-pendente',null);carrinho={};salvar('ev-loja-carrinho',carrinho);atualizarBadge();if(r.pagamento==='retirada'||r.pagamentoStatus==='pago'){pagina='pedidos';mostrar();}else mostrarPagamentoTeste({...r,chave});}catch(err){if(err.status===422){pendente=null;salvar('ev-loja-pendente',null);$('erro-checkout').textContent=err.message+' Volte ao carrinho e confira.';}else $('erro-checkout').textContent=err.message||'Sem confirmação da loja. Tente novamente com o mesmo pedido.';}finally{ocupado=false;if(b.isConnected)b.disabled=false;}});
}
function mostrarPagamentoTeste(p){pagina='pagamento';main.innerHTML=`<h1 class="pagina-titulo">Pagamento de teste</h1><p class="subtitulo">Pedido ${html(p.id)} · ${html(pagamentoNome[p.pagamento])}</p><section class="resumo"><p>Produtos: ${dinheiro(p.valorProdutos)}</p><p>Entrega: ${dinheiro(p.taxaEntrega)}</p><div class="total"><span>Total a pagar</span><strong>${dinheiro(p.valor)}</strong></div><p class="nota-demo">Ambiente simulado. Nenhuma cobrança real, QR bancário ou cartão será utilizado.</p><p class="erro-form" id="erro-pagamento-teste" role="alert"></p><button type="button" class="principal" id="aprovar-teste">Simular pagamento aprovado</button><button type="button" class="secundario" id="recusar-teste">Simular pagamento recusado</button></section><button class="secundario" type="button" id="voltar-pedido-teste">Voltar aos pedidos</button>`;
 $('voltar-pedido-teste').onclick=()=>ir('pedidos');for(const [id,decisao] of [['aprovar-teste','aprovado'],['recusar-teste','recusado']])$(id).onclick=async()=>{if(ocupado)return;ocupado=true;$(id).disabled=true;try{const r=await api('pedidos/pagar-teste',{id:p.id,chave:p.chave,total:p.valor,decisao});salvarPedidoLocal(r,p.chave);pagina='pedidos';mostrar();avisar(r.pagamentoStatus==='pago'?'Pagamento simulado confirmado.':'Pagamento de teste recusado. Você pode tentar novamente.',r.pagamentoStatus!=='pago');}catch(e){$('erro-pagamento-teste').textContent=e.message;}finally{ocupado=false;if($(id))$(id).disabled=false;}};
}
function pedidosTela(){main.innerHTML=`<h1 class="pagina-titulo">Meus pedidos</h1><p class="subtitulo">Pedidos deste aparelho, em demonstração.</p>${painelClube()}${historico.length?`<button type="button" id="atualizar-pedidos" class="secundario">Atualizar situação</button><div id="lista-pedidos">${historico.map(p=>`<article class="pedido"><h2>Pedido ${html(p.id)}</h2><p>${html(p.nomeTeste||'Cliente de teste')}</p><span class="status">${html(p.prontoEm&&['recebido','confirmado'].includes(p.situacao)?(p.entrega==='entrega'?'Pronto para entrega':'Pronto para retirada'):statusNome[p.situacao]||'Recebido')}</span>${p.prontoEm&&['recebido','confirmado'].includes(p.situacao)?`<p class="pedido-pronto">${p.entrega==='entrega'?'Seu pedido está separado e pronto para seguir para entrega.':'Seu pedido já está pronto para retirada na loja!'}</p>`:''}<p>${html(entregaNome[p.entrega]||'')} · ${html(pagamentoNome[p.pagamento]||'')}</p><p><strong>${html({pago:'Pagamento confirmado (teste)',na_loja:'Pagar na loja',pendente:'Aguardando pagamento',recusado:'Pagamento recusado',estornado:'Estornado (teste)'}[p.pagamentoStatus]||'Pedido de versão anterior')}</strong></p>${p.entrega==='retirada'&&p.codigo&&p.situacao!=='cancelado'?`<div class="codigo-retirada"><span>Código para apresentar no caixa</span><strong>${html(p.codigo)}</strong></div>`:''}<ul>${(p.linhas||[]).map(l=>`<li>${html(l.quantidade)} × ${html(l.nome)}</li>`).join('')}</ul>${p.taxaEntrega?`<p>Entrega: ${dinheiro(p.taxaEntrega)}</p>`:''}<div class="pedido-valor"><span>Total</span><strong>${dinheiro(p.valor)}</strong></div>${p.pontosCreditados?`<p class="pedido-pronto">+ ${p.pontosCreditados} pontos de teste nesta compra</p>`:p.pontosPrevistos&&p.pagamentoStatus!=='pago'?`<p>${p.pontosPrevistos} pontos previstos · aguardando pagamento</p>`:''}${p.situacao!=='cancelado'&&['pendente','recusado'].includes(p.pagamentoStatus)?`<button type="button" class="principal" data-pagar-teste="${html(p.id)}">${p.pagamentoStatus==='recusado'?'Tentar pagamento novamente':'Pagar no app (teste)'}</button>`:''}</article>`).join('')}</div>`:'<div class="vazio"><h2>Nenhum pedido por enquanto</h2><p>Seus pedidos aparecem aqui depois que você finalizar.</p><button type="button" class="principal" data-categoria="Todos">Comprar flores</button></div>'}`;$('atualizar-pedidos')?.addEventListener('click',()=>atualizarPedidos(false));main.querySelectorAll('[data-pagar-teste]').forEach(b=>b.onclick=()=>mostrarPagamentoTeste(historico.find(p=>p.id===b.dataset.pagarTeste)));}
async function atualizarPedidos(silencioso=false){if(ocupado||consultandoPedidos||!historico.length)return;const alvo=silencioso?historico.filter(p=>!['concluido','cancelado'].includes(p.situacao)):historico;if(!alvo.length)return;consultandoPedidos=true;const b=$('atualizar-pedidos');if(b)b.disabled=true;try{const r=await api('pedidos/consultar-lote',{pedidos:alvo.map(p=>({id:p.id,chave:p.chave}))}),prontos=[];let mudou=false;for(const novo of r.pedidos||[]){const p=historico.find(x=>x.id===novo.id);if(!p)continue;if(!p.prontoEm&&novo.prontoEm&&['recebido','confirmado'].includes(novo.situacao))prontos.push(novo);if(Object.keys(novo).some(k=>JSON.stringify(p[k])!==JSON.stringify(novo[k])))mudou=true;Object.assign(p,novo);}if(mudou)salvar('ev-loja-pedidos',historico);if(pagina==='pedidos'&&!ocupado&&(mudou||!silencioso))pedidosTela();if(prontos.length){const p=prontos[0];avisar(prontos.length>1?`${prontos.length} pedidos estão prontos!`:p.entrega==='entrega'?'Seu pedido está pronto para entrega!':'Seu pedido está pronto para retirada!');}else if(!silencioso&&r.falhas?.length)avisar('Não foi possível consultar todos os pedidos.',true);}catch(e){if(!silencioso)avisar('Não foi possível consultar os pedidos.',true);}finally{consultandoPedidos=false;if(b?.isConnected)b.disabled=false;}}
function abrirDetalhe(id){const p=produto(id);if(!p)return;let n=1;const d=$('produto-detalhe');d.innerHTML=`<div class="modal-foto">${foto(p)}</div><h2 class="modal-titulo" id="modal-titulo">${html(p.nome)}</h2><p class="subtitulo">${html(p.categoria)} · Disponível na loja</p><div class="preco">${p.preco<p.precoNormal?`<del>${dinheiro(p.precoNormal)}</del>`:''}<strong>${dinheiro(p.preco)}</strong></div><div class="modal-rodape"><div class="qtd"><button type="button" id="det-menos">−</button><span id="det-qtd">1</span><button type="button" id="det-mais">+</button></div><button type="button" class="principal" id="det-add">Adicionar</button></div>`;$('det-menos').onclick=()=>{n=Math.max(1,n-1);$('det-qtd').textContent=n;};$('det-mais').onclick=()=>{n=Math.min(50,n+1);$('det-qtd').textContent=n;};$('det-add').onclick=()=>{mudarQuantidade(id,n);$('produto-modal').close();};$('produto-modal').showModal();}
function ir(n){if(ocupado)return;clearTimeout(timer);$('mensagem').hidden=true;pagina=n;if(n==='inicio'){busca='';categoria='Todos';}mostrar();if(n==='pedidos')void atualizarPedidos();else if(['inicio','buscar','carrinho'].includes(n))void refrescarCatalogo();}
function mostrar(rolar=true){document.querySelectorAll('.navegacao button').forEach(b=>{if(b.dataset.pagina===pagina||b.dataset.pagina==='carrinho'&&pagina==='checkout')b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});if(pagina==='inicio')home();else if(pagina==='buscar')pesquisar();else if(pagina==='carrinho')carrinhoTela();else if(pagina==='checkout')checkout();else if(pagina==='pedidos')pedidosTela();atualizarBadge();atualizarAtalhoDoClube();if(rolar)window.scrollTo(0,0);}
main.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.boasVindas){if(!bonusResgatado()){salvar('ev-previa-boas-vindas',true);avisar('Presente ativado! '+(lojaConfig.clube?.lancamento?.bonusBoasVindas||0)+' pontos entram no seu Clube na primeira compra.');mostrar(false);atualizarAtalhoDoClube();setTimeout(()=>$('clube-espaco-verde')?.scrollIntoView({behavior:'smooth',block:'center'}),150);}return;}if(b.dataset.add)mudarQuantidade(b.dataset.add,1);else if(b.dataset.sub)mudarQuantidade(b.dataset.sub,-1);else if(b.dataset.detalhe)abrirDetalhe(b.dataset.detalhe);else if(b.dataset.categoria){categoria=b.dataset.categoria;busca='';ir('buscar');}});
document.querySelectorAll('.navegacao button').forEach(b=>b.onclick=()=>ir(b.dataset.pagina));$('topo-carrinho').onclick=()=>ir('carrinho');$('topo-clube').onclick=()=>{ir('inicio');$('clube-espaco-verde')?.scrollIntoView({block:'start'});};$('fechar-modal').onclick=()=>$('produto-modal').close();
async function carregar(){try{const r=await api('catalogo');produtos=r.produtos||[];campanhas=r.campanhas||[];lojaConfig=r.configuracao||lojaConfig;ultimoCatalogo=Date.now();$('nome-loja').textContent=r.loja;mostrar();}catch(e){main.innerHTML=`<div class="vazio"><h2>Loja indisponível</h2><p>${html(e.message)}</p><button type="button" class="principal" id="tentar">Tentar novamente</button></div>`;$('tentar').onclick=carregar;}}
async function refrescarCatalogo(){if(atualizandoCatalogo||ocupado||pendente||document.hidden||!['inicio','buscar','carrinho'].includes(pagina)||Date.now()-ultimoCatalogo<5000)return;atualizandoCatalogo=true;try{const r=await api('catalogo'),novos=r.produtos||[];ultimoCatalogo=Date.now();if(pendente||ocupado||pagina==='checkout')return;const novasCampanhas=r.campanhas||[];lojaConfig=r.configuracao||lojaConfig;if(JSON.stringify(novos)===JSON.stringify(produtos)&&JSON.stringify(novasCampanhas)===JSON.stringify(campanhas))return;campanhas=novasCampanhas;const mudou=Object.keys(carrinho).some(id=>{const a=produto(id),b=novos.find(p=>p.id===id);return !b||!a||a.preco!==b.preco;});produtos=novos;for(const id of Object.keys(carrinho))if(!produto(id))delete carrinho[id];salvar('ev-loja-carrinho',carrinho);if(pagina==='buscar'&&$('resultados-busca')){resultados();atualizarBadge();}else if(['inicio','carrinho'].includes(pagina))mostrar(false);if(mudou)avisar('Preços ou disponibilidade do carrinho foram atualizados. Confira.');}catch{}finally{atualizandoCatalogo=false;}}
setInterval(() => {
  const relogio = $('tempo-hora-maluca');
  if (!relogio) return;
  const restante = horaMalucaRestante();
  relogio.textContent = tempoDaOferta(restante);
  if (!restante) void refrescarCatalogo();
}, 1000);
setInterval(()=>{const r=$('tempo-lancamento');if(r)r.textContent=tempoLancamento(lancamentoRestante());},30000);setInterval(refrescarCatalogo,20000);setInterval(()=>{if(!document.hidden)void atualizarPedidos(true);},5000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){void refrescarCatalogo();void atualizarPedidos(true);}});
carregar();void atualizarPedidos(true);
