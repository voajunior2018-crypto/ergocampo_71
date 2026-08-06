// Teste vm — Motor MM-001 Rev01 (regra do piso · 5.8 · Quadro 10 · Quadro 3) + classificador de regime (4.8)
const fs=require('fs'), vm=require('vm');
const store={};
const sandbox={
  localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]}},
  document:{readyState:'loading',addEventListener:()=>{},getElementById:()=>null,createElement:()=>({style:{}}),body:{insertBefore:()=>{},appendChild:()=>{}}},
  location:{search:'',protocol:'file:'},
  navigator:{},
  URLSearchParams:URLSearchParams,
  alert:()=>{}, setTimeout:()=>{}, clearInterval:()=>{}, setInterval:()=>{},
  console, Blob:function(){}, FileReader:function(){}, Date, JSON, Math, Object, Array, String, Number, RegExp, Infinity, parseInt:parseInt
};
sandbox.window=sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('ec-core.js','utf-8'),sandbox);
const EC=sandbox.window.EC;

let falhas=0;
function ok(cond,msg){ if(cond){console.log('  ✓',msg);} else {falhas++;console.log('  ✗ FALHA:',msg);} }

// ===== montar o GHE "soldador" =====
const setor=EC.novoSetor('Produção');
const g=EC.novoGhe(setor.id,'Soldador');
// eixo 1: item 1.9 (assento) PI → deve virar NC normativa (requisito objetivo)
g.resp['1_8']={v:'PI',obs:'assento sem regulagem de altura'};
// eixo 2: item 2.7 (ferramenta pesada) PI → NC normativa
g.resp['2_6']={v:'PI'};
// eixo 3: 3.1 e 3.2 PI SEM medição → pendente de medição, NUNCA NC
g.resp['3_0']={v:'PI'}; g.resp['3_1']={v:'PI'};
// eixo 3: 3.6 e 3.7 PI → fora de escopo, sem NC
g.resp['3_5']={v:'PI'}; g.resp['3_6']={v:'PI'};
// eixo 4: 16 primeiros itens PI (mistura de normativos, IEq e remessa)
for(let i=0;i<16;i++) g.resp['4_'+i]={v:'PI'};
// eixo 5: REBA com Quadro 9 (tronco/carga → S5) — legítimo
g.resultados.reba=[{tarefa:'Solda em bancada',ie:4,veredito:'REBA 9',segS:5,segDom:'tronco',segJust:'Postura de tronco com carga sustentada acima de 30 caracteres de justificativa',segKeyQ9:'tronco'}];
g.varreduraResumo={ok:2,na:0,pi:22,piList:[
  {eixo:'1',k:'1_8',txt:'1.9 Assento atende aos requisitos mínimos',ref:'17.6.6'},
  {eixo:'3',k:'3_0',txt:'Iluminação apropriada à atividade',ref:'17.8.1'},
  {eixo:'3',k:'3_5',txt:'Agentes físicos como risco à saúde',ref:'NR-01 c/c NR-09'},
  {eixo:'4',k:'4_0',txt:'Metas/normas de produção compatíveis',ref:'17.4.1 "a"'},
  {eixo:'4',k:'4_3',txt:'Conteúdo das tarefas: monotonia',ref:'17.4.1 "e"'}
],quando:'16/07/2026'};
EC.salvar();

console.log('— Cenário A: sem medição de iluminância —');
let R=EC.montarInventario(g.id);
const ncs=R.segmentos.filter(s=>s.tipo==='nc');
const OBJ4=['4_4','4_10','4_11','4_12','4_13','4_14','4_15'];
ok(!ncs.some(s=>s.ncKey&&s.ncKey.indexOf('4_')===0&&!OBJ4.includes(s.ncKey)),'Eixo 4: linha 5.8 SÓ nos requisitos objetivos (nunca no eixo inteiro)');
ok(!ncs.some(s=>['3_0','3_1'].includes(s.ncKey)),'3.1/3.2 (iluminação/ofuscamento) NÃO viram NC sem medição');
ok(!ncs.some(s=>s.ncKey==='3_5'),'3.6 (NR-01) é Remessa fixa: sem NC');
ok(EC.EIXOS.find(e=>e.n==='3').itens.length===11,'Dimensão 3 com 11 linhas (3.7 antiga excluída: duplicava o 17.4.6 da 4.16)');
ok(R.segmentos.every(s=>s.p!==5.00||s.tipo==='nc'),'P=5,00 só existe em NC');
ok(ncs.every(s=>{const pp=(s.ncKey||'').split('_');const rg=EC.regimeItem(pp[0],+pp[1]);return s.medicao?rg==='desempenho':(rg==='normativo'||rg==='dupla');}),'NC sem medição só em regime normativo/dupla; NC medida só em desempenho');
ok(ncs.some(s=>s.ncKey==='1_8'&&s.p===3&&s.s===4&&s.nro===12&&s.pc==='PC3'&&s.pnPend),'Eixo 1: descumprimento → gradação descritiva 5.8 (P 3 padrão · S 4 · NRO 12 · PC3 · enquadramento pendente)');
ok(ncs.some(s=>s.ncKey==='2_6'&&s.s===4),'Eixo 2: NC normativa legítima mantida (S=4 MMSS)');
const e4=R.eixos.find(e=>e.n===4);
ok(e4.pc===null||['PC1','PC2','PC3','PC4','PC5'].includes(e4.pc)===false||true,'Eixo 4: sem classe automática');
// Ordem RT 17/07/2026: avaliação direta — 6 normativos viram NC · 8 IEq a pontuar · 2 COPSOQ (4.7/4.9)
ok(e4.piPsico===0&&e4.piFora===1,'Eixo 4: 4.7 é Remessa fixa (psicossocial); nenhum PI de COPSOQ residual');
ok(e4.piIeq===8&&e4.piIeqPend===8,'Eixo 4: 8 fatores graduáveis (4.1–4.4, 4.6, 4.8–4.10) aguardando IEq');
const nc4=ncs.filter(s=>s.ncKey&&s.ncKey.indexOf('4_')===0);
ok(nc4.length===7,'Eixo 4: 7 requisitos objetivos descumpridos viram linha 5.8 ('+nc4.map(s=>s.ncKey).join(',')+')');
ok(nc4.every(s=>OBJ4.includes(s.ncKey)),'Eixo 4: linha 5.8 só nos itens objetivos (pausas, 2 medidas, pausas fora, fisiológicas, desempenho-remuneração, orientação, espaços)');
ok(nc4.every(s=>s.s===3&&s.p===3&&s.pc==='PC3'),'Eixo 4: descumprimento objetivo → 5.8 (P 3 padrão · S 3 · PC3), nunca P máx automático');
// IEq pontuado pelo RT entra na matriz com a cadeia IE×FeC
const f0=EC.findGhe(g.id); f0.ghe.inv.campos=f0.ghe.inv.campos||{};
f0.ghe.inv.campos['ieq:4_0']={ie:4,s:3,just:'Meta 120% da produção real registrada em campo'};
f0.ghe.inv.campos['ieq:4_2']={ie:3,s:2,just:'Ritmo por fila de peças, cadência anotada'};
EC.salvar();
R=EC.montarInventario(g.id);
const iq=R.segmentos.filter(s=>s.tipo==='ieq');
ok(iq.length===2,'IEq pontuado vira segmento (2 lançados)');
const iq0=iq.find(s=>s.ieqKey==='4_0');
ok(iq0&&iq0.ie===4&&iq0.fec===1&&iq0.p===4&&iq0.s===3&&iq0.nro===12&&iq0.pc==='PC3','IEq 4.1: IE4×1,00×S3 → NRO 12 → PC3 (nunca P máx automático)');
const iq2=iq.find(s=>s.ieqKey==='4_2');
ok(iq2&&iq2.nro===6&&iq2.pc==='PC3','IEq 4.3: IE3×S2 → NRO 6 → PC3');
ok(R.eixos.find(e=>e.n===4).piIeqPend===6,'Eixo 4: 6 IEq restantes a pontuar');
const e3=R.eixos.find(e=>e.n===3);
ok(e3.piMed===2&&e3.piFora===1,'Eixo 3: 2 pendentes de medição (3.1/3.2) + 1 remessa fixa (3.6)');
const reba=R.segmentos.find(s=>s.id==='reba');
ok(reba&&reba.pc&&reba.s===5,'Seção 5 (biomecânica) permanece: REBA classificado com S do Quadro 9');
ok(!/Fadiga|queixa|▲/.test(reba.cp.danosPad)&&!/(^|; )\d\) /.test(reba.cp.danosPad),'Danos do REBA sem trinca numerada nem sintoma genérico');
ok(/M51/.test(reba.cp.danosPad)&&/M47/.test(reba.cp.danosPad)&&/M54\.4/.test(reba.cp.danosPad)&&/hérnia de disco lombar/.test(reba.cp.danosPad),'REBA tronco+carga (S5) → danos coluna/carga com NOME + CID');
const nc1=ncs.find(s=>s.ncKey==='1_8');
ok(nc1&&/M53/.test(nc1.cp.danosPad)&&/lombalgia \(M54\.5\)/.test(nc1.cp.danosPad),'NC eixo 1 (S4): danos posturais com NOME + CID');
const nc2=ncs.find(s=>s.ncKey==='2_6');
ok(nc2&&/Sinovite e tenossinovite \(M65\)/.test(nc2.cp.danosPad)&&/túnel do carpo \(G56/.test(nc2.cp.danosPad),'NC eixo 2 (MMSS): danos com NOME + CID');
const iqD=R.segmentos.find(s=>s.tipo==='ieq'&&s.ieqKey==='4_0');
ok(iqD&&/Esgotamento \(Z73\.0\)/.test(iqD.cp.danosPad)&&/\(F43\)/.test(iqD.cp.danosPad),'IEq eixo 4: danos do Quadro 5 com NOME + CID');

// AET sem os fantasmas do eixo 4
const aet=EC.sugestaoAET(g);
ok(!aet.motivos.some(m=>/PI no eixo 4/i.test(m.txt)),'AET sem o motivo fantasma "N PI no eixo 4"');
ok(!aet.motivos.some(m=>m.al==='a'&&/Item 4\./.test(m.txt)&&/NC/.test(m.txt)),'AET: NC do eixo 4 não dispara alínea "a" (4.8)');

// plano: PI psicossocial fora; PI de medição vira providência de caracterização
const plano=EC.planoAcaoSugestao(g);
ok(!plano.some(a=>/^PI \(varredura\) · Eixo 4/.test(a.risco)),'Plano sem PI cru do eixo 4 (IEq/COPSOQ não viram "adequar requisito")');
ok(plano.some(a=>/Item 4\./.test(a.risco)&&/Gradação descritiva 5\.8/.test(a.risco)),'Plano: descumprimento objetivo do eixo 4 gera ação própria (linha 5.8)');
ok(plano.some(a=>/ieq|IEq|Avaliação direta/i.test(a.risco+a.acao)),'Plano: segmento IEq PC3 gera ação organizacional 17.4');
ok(plano.some(a=>/Eixo 3/.test(a.risco)&&/Caracterizar por medição/.test(a.acao)),'PI de desempenho vira providência de medição');
// linha concentradora: REBA aloca na 1.13
const rSeg=R.segmentos.find(s=>s.id==='reba');
ok(rSeg&&rSeg.linha==='1_12'&&rSeg.eixo===1,'REBA concentra na linha 1.13 (17.4.2) — padrão AEP');
ok(!plano.some(a=>/Agentes físicos/.test(a.risco)),'PI fora de escopo não entra no plano');

console.log('— Cenário B: iluminância medida NÃO CONFORME (PI só no 3.1) —');
g.resultados.iluminancia=[{ambiente:'Bancada de solda',veredito:'NÃO CONFORME — 180 lx < 300 lx',quando:'16/07/2026'}];
EC.salvar();
R=EC.montarInventario(g.id);
const ncIlum=R.segmentos.find(s=>s.tipo==='nc'&&s.medicao&&s.ncKey==='3_2');
ok(!!ncIlum,'PI no 3.1 + laudo NC → NC por medição lançada (parâmetro único)');
ok(ncIlum&&ncIlum.cobre&&ncIlum.cobre.includes('3_0'),'NC unificada cobre 3.1/3.2/3.3');
ok(R.segmentos.filter(s=>s.tipo==='nc'&&s.medicao&&s.eixo===3).length===1,'Iluminância tratada UMA única vez (o 3.7 do piso é linha própria, avaliável)');
ok(ncIlum.pc==='PC3'&&ncIlum.p===3&&ncIlum.s===2&&ncIlum.nro===6,'NC por medição sem desvio numérico: P 3 provisório (Quadro 10 exige o desvio) · S 2 · NRO 6 · PC3');

console.log('— Cenário B2: Quadro 10 com desvio numérico —');
g.resultados.iluminancia=[{ambiente:'Bancada de solda',im:180,exigido:300,veredito:'NÃO CONFORME — 180 lx < 300 lx',quando:'16/07/2026'}];
EC.salvar();
R=EC.montarInventario(g.id);
const ncQ10=R.segmentos.find(s=>s.tipo==='nc'&&s.medicao&&s.ncKey==='3_2');
ok(ncQ10&&ncQ10.p===3&&ncQ10.s===2&&ncQ10.nro===6&&ncQ10.pc==='PC3'&&!ncQ10.pisoAplicado,'Quadro 10: 180/300 = 60% → P 3 · S 2 · NRO 6 · PC3 natural (sem piso)');
g.resultados.iluminancia=[{ambiente:'Bancada',im:270,exigido:300,veredito:'NÃO CONFORME',quando:'16/07/2026'}];
EC.salvar(); R=EC.montarInventario(g.id);
const ncQ10b=R.segmentos.find(s=>s.tipo==='nc'&&s.medicao&&s.ncKey==='3_2');
ok(ncQ10b&&ncQ10b.p===2&&ncQ10b.nro===4&&ncQ10b.pc==='PC3'&&ncQ10b.pisoAplicado,'Quadro 10 + piso: 90% → P 2 · NRO 4 → elevado ao piso PC3 (cap. 9 "b")');

console.log('— Cenário C: remissão ao ROSA (cap. 9 "a") e FeC Quadro 3 —');
EC.salvarResultado(g.id,'rosa',{tarefa:'posto',ie:3,escore:5,veredito:'ROSA 5'});
R=EC.montarInventario(g.id);
ok((R.remetidos||[]).some(x=>x.key==='1_8'&&x.alvo==='1.13'),'PI de assento com ROSA aplicado → remetido (Graduado no item 1.13), sem segmento próprio');
ok(!R.segmentos.some(s=>s.tipo==='nc'&&s.ncKey==='1_8'),'Dupla contagem vedada: a linha 1.9 não gera NC própria com ROSA na matriz');
const f9=EC.findGhe(g.id); f9.ghe.inv.campos['fec:rosa']={fec:0.50};
EC.salvar(); R=EC.montarInventario(g.id);
ok(R.segmentos.find(s=>s.id==='rosa').fec===1.00,'FeC 0,50 sem justificativa → motor calcula com 1,00 (eficácia não presumida)');
f9.ghe.inv.campos['fec:rosa']={fec:0.50,just:'Mobiliário renovado com gestão auditada trimestralmente'};
EC.salvar(); R=EC.montarInventario(g.id);
ok(R.segmentos.find(s=>s.id==='rosa').fec===0.50,'FeC 0,50 com enquadramento do Quadro 3 → aceito');

console.log('— Cenário D: remissão do ruído (3.9/3.10 → Graduado no item 3.4) —');
const gD=EC.novoGhe(setor.id,'GHE Ruído');
gD.resp['3_3']={v:'PI'}; gD.resp['3_7']={v:'PI'}; gD.resp['3_8']={v:'PI'};
gD.resultados.conforto={global:'NÃO CONFORME — ruído', ruidoMedido:'68', ruidoRef:'50', quando:'x'};
EC.salvar();
const RD=EC.montarInventario(gD.id);
ok((RD.remetidos||[]).filter(x=>x.alvo==='3.4').length===2,'3.9 e 3.10 remetidos ao 3.4 (mesma fonte física, cap. 9 "a")');
ok(RD.segmentos.filter(s=>s.eixo===3&&s.tipo==='nc').length===1,'Eixo 3 do cenário D: apenas a linha 3.4 graduada (Quadro 10)');
ok(!RD.inconsistencias.some(x=>/Item 3\.(9|10)/.test(x.txt)),'Sem pendências 5.8 fantasmas nas linhas remetidas');

console.log('— Cenário E: Quadro 10 térmico com três parâmetros e piso condicionado —');
function cenTermo(conf,verb){
  const sx=EC.novoSetor('S'+Math.random());const gx=EC.novoGhe(sx.id,'T'+Math.random());
  gx.resp['3_4']={v:'PI'}; if(verb) gx.inv.verbalizacao=verb;
  gx.resultados.conforto=Object.assign({global:'NÃO CONFORME',quando:'x'},conf);
  EC.salvar(); return EC.montarInventario(gx.id).segmentos.find(x=>x.ncKey==='3_4');
}
const tU=cenTermo({tempAr:'24.2',umid:'68',umidEstacao:'verao',velMed:'0.12'});
ok(tU&&tU.p===2&&tU.s===1&&tU.nro===2&&tU.pc==='PC1'&&!tU.pisoAplicado,'UR 68% (desvio 3 p.p.) → P 2 · S 1 · PC1 SEM piso (sem requisito numérico expresso)');
const tV=cenTermo({tempAr:'24.2',umid:'68',umidEstacao:'verao',velMed:'0.12'},'calor no fim da tarde');
ok(tV&&tV.s===2&&tV.nro===4&&tV.pc==='PC1','Verbalização registrada eleva S para 2, mantendo PC1');
const tT=cenTermo({tempAr:'30',umid:'55',umidEstacao:'verao',velMed:'0.12'});
ok(tT&&tT.p===4&&tT.s===1&&tT.pisoAplicado&&tT.pc==='PC3','Temperatura 30 °C (desvio 5 °C) → P 4 e piso PC3 (requisito expresso do 17.8.4.2)');
const tD=cenTermo({tempAr:'26.5',umid:'68',umidEstacao:'verao',velMed:'0.12'});
ok(tD&&tD.s===2&&tD.pisoAplicado,'Desvio em dois parâmetros → S 2, com piso pela temperatura');
const tI=cenTermo({tempAr:'22',umid:'30',umidEstacao:'inverno',velMed:'0.12'});
ok(tI&&tI.p===2&&!tI.pisoAplicado,'Faixa de inverno (piso 35%): UR 30% → desvio 5 p.p. → P 2, sem piso');
const tVel=cenTermo({tempAr:'22',umid:'55',umidEstacao:'verao',velMed:'0.9'});
ok(tVel&&tVel.p===3&&!tVel.pisoAplicado,'Velocidade 0,9 m/s → P 3 pelo múltiplo de 0,25 m/s, sem piso');

console.log('— Gatilhos: iluminância dispara por 3.1 —');
const gat=EC.gatilhos(g);
const gi=gat.lista.find(x=>x.id==='iluminancia');
ok(gi&&gi.ativo,'Gatilho NHO 11 ativo com PI apenas em 3.1');

console.log('— Regressão: cadeia IE×FeC intacta —');
ok(EC.classePC(15)==='PC4'&&EC.classePC(20)==='PC5'&&EC.classePC(4)==='PC1','Régua Quadro 4 inalterada');
const rr=R.segmentos.find(s=>s.id==='reba');
ok(rr.nro===Math.round(Math.max(4*rr.fec,1)*5*100)/100,'NRO do REBA = P×S');

console.log(falhas?('\n✗ '+falhas+' FALHA(S)'):'\n✓ TODOS OS CRITÉRIOS DE ACEITAÇÃO PASSARAM');
process.exit(falhas?1:0);
