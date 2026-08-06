/* ============================================================
   EC-CORE · núcleo compartilhado do ErgoCampo
   ------------------------------------------------------------
   Uma única fonte de verdade no aparelho:
     ec_projeto_v1  → projeto (empresa avaliada) → setores → GHEs
                      cada GHE guarda a varredura E os resultados
                      das avaliações (iluminância, conforto, NIOSH,
                      Corlett), permitindo o relatório consolidado.
     ec_brand       → marca do profissional (sai nos PDFs)
     ec_ctx         → GHE ativo (contexto passado entre as telas)
   Migração automática: se existir o antigo 'voaseg_v1' (varredura
   isolada), ele é importado na primeira carga e preservado.
   ============================================================ */
(function(){
  const K_PROJ='ec_projeto_v1', K_BRAND='ec_brand', K_CTX='ec_ctx', K_LEGADO='voaseg_v1';

  function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,6); }
  function esc(s){ return (s==null?'':String(s)).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
  function hoje(){ const d=new Date(); return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear(); }

  /* ---------- projeto ---------- */
  let _proj=null;
  function novoProjeto(){ return {empresa:'',resp:'',dataRef:'',setores:[]}; }
  function migrarLegado(p){
    try{
      const leg=JSON.parse(localStorage.getItem(K_LEGADO)||'null');
      if(leg && Array.isArray(leg.setores) && leg.setores.length){
        leg.setores.forEach(s=>{
          (s.ghes||[]).forEach(g=>{ if(!g.resultados) g.resultados={}; });
          p.setores.push(s);
        });
        p._migrado=true;
      }
    }catch(e){}
    return p;
  }
  function proj(){
    if(_proj) return _proj;
    try{ _proj=JSON.parse(localStorage.getItem(K_PROJ)||'null'); }catch(e){ _proj=null; }
    if(!_proj){ _proj=migrarLegado(novoProjeto()); salvar(); }
    if(!Array.isArray(_proj.setores)) _proj.setores=[];
    migrarEixo1(_proj);
    migrarV68(_proj);
    migrarV69(_proj);
    return _proj;
  }
  // Eixo 1 passou de 8 para 11 itens (alinhado ao inventário 1.1–1.11).
  // Remapeia respostas antigas para os novos índices, uma única vez por GHE.
  function migrarEixo1(p){
    const mapa={0:0,1:1,2:2,3:3,4:4,5:5,6:8,7:10};
    let mudou=false;
    p.setores.forEach(st=>(st.ghes||[]).forEach(g=>{
      if(g._e1v2||!g.resp) return;
      // padrão novo detectado (chaves além do formato de 8 itens)? marca e não migra
      if(Object.keys(g.resp).some(k=>/^1_(8|9|10|11)$/.test(k))){ g._e1v2=true; mudou=true; return; }
      const antigas={};
      Object.keys(g.resp).forEach(k=>{
        const m=k.match(/^1_(\d+)$/);
        if(m){ antigas[+m[1]]=g.resp[k]; delete g.resp[k]; }
      });
      Object.keys(antigas).forEach(i=>{
        const novo=mapa[i]; if(novo!=null) g.resp['1_'+novo]=antigas[i];
      });
      g._e1v2=true; mudou=true;
    }));
    if(mudou){ try{ localStorage.setItem(K_PROJ,JSON.stringify(p)); }catch(e){} }
  }

  // ---------- migração v68: checklist antigo → índice de 69 linhas ----------
  // Mapeia as respostas gravadas na estrutura anterior (eixo1 12 itens, eixo2
  // 11, eixo3 7, eixo4 17, 5B) para as novas posições. Item agrupado (17.6.6)
  // replica a resposta nas linhas desmembradas; itens sem correspondente
  // migram como observação para não perder registro de campo.
  function migrarV68(p){
    let mudou=false;
    const mapa1={0:0,1:1,2:2,3:3,4:4,5:5,6:6,7:7,9:9,11:11};          // diretos eixo 1
    const mapa2={0:0,2:1,3:2,4:3,6:5,7:6,8:7,9:8,10:9};               // eixo 2 velho→novo
    const mapa3={0:0,1:1,2:2,3:3,4:4,5:5,6:6};                        // eixo 3 (mesmos índices)
    const mapa4={0:0,1:1,2:2,3:3,4:4,7:5,6:6,8:7,9:9,10:10,11:11,12:12,13:13,14:14,15:15};
    const mapa5B={0:3,1:2,2:5,3:5,4:1};                               // 5B → linhas 5.x
    p.setores.forEach(st=>(st.ghes||[]).forEach(g=>{
      if(g._v68||!g.resp) return;
      const r=g.resp, novo={};
      const mv=(mapa,e)=>Object.keys(r).forEach(k=>{
        const m=k.match(new RegExp('^'+e+'_(\\d+)$')); if(!m) return;
        const dst=mapa[+m[1]]; if(dst!=null&&!novo[e+'_'+dst]) novo[e+'_'+dst]=r[k];
      });
      mv(mapa1,'1'); mv(mapa2,'2'); mv(mapa3,'3'); mv(mapa4,'4');
      // 17.6.6 agrupado (velho 1_8) → replica em 1.9 e 1.15–1.18
      if(r['1_8']) ['1_8','1_14','1_15','1_16','1_17'].forEach(k=>{ if(!novo[k]) novo[k]=JSON.parse(JSON.stringify(r['1_8'])); });
      // conservação (velho 1_10) → observação anexada à 1.1
      if(r['1_10']&&r['1_10'].obs){ novo['1_0']=novo['1_0']||{v:r['1_10'].v}; novo['1_0'].obs=((novo['1_0'].obs||'')+' · conservação: '+r['1_10'].obs).trim(); }
      // posto da máquina (velho 2_1) → observação na 4.16 (17.4.6)
      if(r['2_1']&&r['2_1'].obs){ novo['4_15']=novo['4_15']||{v:r['2_1'].v}; novo['4_15'].obs=((novo['4_15'].obs||'')+' · posto da máquina: '+r['2_1'].obs).trim(); }
      // suporte de documentos (velho 2_5) → observação na 2.3
      if(r['2_5']&&r['2_5'].obs){ novo['2_2']=novo['2_2']||{v:r['2_5'].v}; novo['2_2'].obs=((novo['2_2'].obs||'')+' · suporte de documentos: '+r['2_5'].obs).trim(); }
      // jornada estendida (velho 4_5) e noturno (velho 4_16) → nota na jornada
      ['4_5','4_16'].forEach(k=>{ if(r[k]&&r[k].obs){ g.jornada=((g.jornada||'')+' · '+r[k].obs).trim(); } });
      // 5B → linhas 5
      Object.keys(r).forEach(k=>{ const m=k.match(/^5B_(\d+)$/); if(!m) return;
        const dst=mapa5B[+m[1]]; if(dst!=null&&!novo['5_'+dst]) novo['5_'+dst]=r[k]; });
      // triagem e demais chaves preservadas
      Object.keys(r).forEach(k=>{ if(/^(T5_|6_|A1_|A2_|F_)/.test(k)&&!novo[k]) novo[k]=r[k]; });
      g.resp=novo; g._v68=true; mudou=true;
    }));
    if(mudou){ try{ localStorage.setItem(K_PROJ,JSON.stringify(p)); }catch(e){} }
  }

  // ---------- migração v69: exclusão da linha 3.7 (17.4.6 c/c NR-08) ----------
  // A linha era duplicata do 17.4.6 já avaliado na 4.16 e citava dispositivo
  // que não trata de piso. Respostas gravadas em 3_6 migram como observação
  // para a 4.16; as linhas seguintes do eixo 3 sobem uma posição.
  function migrarV69(p){
    let mudou=false;
    p.setores.forEach(st=>(st.ghes||[]).forEach(g=>{
      if(g._v69||!g.resp) return;
      const r=g.resp, novo={};
      Object.keys(r).forEach(k=>{
        const m=k.match(/^3_(\d+)$/);
        if(!m){ novo[k]=r[k]; return; }
        const i=+m[1];
        if(i===6){                                   // antiga 3.7: vira observação na 4.16
          const obs=((r[k]||{}).obs||'').trim();
          if(obs){ novo['4_15']=novo['4_15']||{v:(r['4_15']||{}).v||r[k].v};
                   novo['4_15'].obs=(((novo['4_15'].obs)||((r['4_15']||{}).obs)||'')+' · piso e circulação: '+obs).trim(); }
          return;
        }
        novo['3_'+(i>6?i-1:i)]=r[k];
      });
      if(r['4_15']&&!novo['4_15']) novo['4_15']=r['4_15'];
      g.resp=novo; g._v69=true; mudou=true;
    }));
    if(mudou){ try{ localStorage.setItem(K_PROJ,JSON.stringify(p)); }catch(e){} }
  }

  function salvar(){
    try{
      // trava otimista multi-aba/multi-janela: se OUTRA aba salvou depois de
      // nós termos carregado, sobrescrever cegamente apagaria o trabalho dela.
      _proj.mut=(_proj.mut||0);
      let armazenado=null;
      try{ armazenado=JSON.parse(localStorage.getItem(K_PROJ)||'null'); }catch(_){}
      if(armazenado && (armazenado.mut||0)>_proj.mut){
        const ok=confirm('ATENÇÃO: os dados deste projeto foram alterados em OUTRA aba ou janela depois que esta foi aberta.\n\nOK = sobrescrever (o que a outra aba salvou será perdido)\nCancelar = não salvar agora (recarregue esta página para ver os dados atuais)');
        if(!ok) return false;
        _proj.mut=(armazenado.mut||0);   // assume a dianteira a partir do estado mais novo
      }
      _proj.mut++;
      localStorage.setItem(K_PROJ,JSON.stringify(_proj)); return true;
    }
    catch(e){ alert('Não foi possível salvar (armazenamento cheio). Exporte um backup no painel e libere espaço.'); return false; }
  }
  // pedir ao navegador ARMAZENAMENTO PERSISTENTE (protege o projeto contra
  // expurgo automático de sites pouco visitados — crítico em celular/campo)
  try{ if(navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(()=>{}); }catch(e){}

  /* ---------- setores e GHEs ---------- */
  function novoSetor(nome){ const s={id:uid(),nome:nome,ghes:[]}; proj().setores.push(s); salvar(); return s; }
  function novoGhe(setorId,nome){
    const s=proj().setores.find(x=>x.id===setorId); if(!s) return null;
    const g={id:uid(),nome:nome,setor_func:'',efetivo:'',obsGeral:'',resp:{},resultados:{},_e1v2:true,
             inv:{dataAval:'',descSetor:'',descAtividade:'',jornada:'',criterioAgrup:'',
                  funcoes:[],verbalizacao:'',acaoPrioritaria:''}};
    s.ghes.push(g); salvar(); return g;
  }
  function findGhe(gheId){
    for(const s of proj().setores){
      const g=(s.ghes||[]).find(x=>x.id===gheId);
      if(g){ if(!g.resultados) g.resultados={}; if(!g.inv) g.inv={dataAval:'',descSetor:'',descAtividade:'',jornada:'',criterioAgrup:'',funcoes:[],verbalizacao:'',acaoPrioritaria:''}; return {setor:s,ghe:g}; }
    }
    return null;
  }

  /* ---------- contexto ativo (GHE em avaliação) ---------- */
  function ctxId(){
    const u=new URLSearchParams(location.search).get('ghe');
    if(u){ try{localStorage.setItem(K_CTX,u);}catch(e){} return u; }
    try{ return localStorage.getItem(K_CTX)||null; }catch(e){ return null; }
  }
  function setCtx(id){ try{ id?localStorage.setItem(K_CTX,id):localStorage.removeItem(K_CTX);}catch(e){} }
  function ctx(){ const id=ctxId(); return id?findGhe(id):null; }

  /* ---------- resultados das avaliações ---------- */
  // Tipos que aceitam VÁRIOS registros por GHE (várias tarefas, vários ambientes)
  const MULTI=['niosh','iluminancia','rosa','kimlhc','kimpp','strain','reba','rula','ocra','lifft','owas','shoulder','duet','nasatlx'];
  // ITEM 2 da OS (Opção A): aguardando documentação metodológica — Rev02.
  // Métodos SEM faixa de conversão no Quadro 8 da Rev01: desativados na
  // versão comercial (código preservado; dados salvos preservados no storage).
  // OWAS permanece ativo por exigência do Item 6 da própria OS (dupla
  // severidade REBA/OWAS) — divergência registrada: incluir no Quadro 8 na Rev02.
  const DESATIVADOS={nasatlx:true,lifft:true,shoulder:true,duet:true};
  function metodoAtivo(id){ return !DESATIVADOS[id]; }
  function arr(res,tipo){ // normaliza: registro antigo (objeto único) vira lista de 1
    const v=(res||{})[tipo];
    if(v==null) return [];
    return Array.isArray(v)?v:[v];
  }
  function salvarResultado(gheId,tipo,dados){
    const f=findGhe(gheId); if(!f) return false;
    dados.quando=hoje();
    if(MULTI.includes(tipo)){
      const lista=arr(f.ghe.resultados,tipo); lista.push(dados);
      f.ghe.resultados[tipo]=lista;
    }
    else f.ghe.resultados[tipo]=dados;
    return salvar();
  }
  function removerResultado(gheId,tipo,idx){
    const f=findGhe(gheId); if(!f) return false;
    if(MULTI.includes(tipo)){ const l=arr(f.ghe.resultados,tipo); l.splice(idx,1); f.ghe.resultados[tipo]=l; }
    else delete f.ghe.resultados[tipo];
    return salvar();
  }


  /* ---------- FICHA DE VARREDURA — fonte única dos 6 eixos + anexos ----------
     Usada pela varredura (preenchimento) e pelo relatório consolidado
     (transcrição integral para AEP/AET). ---------- */
  const EIXOS = [
 /* ========== ÍNDICE DE VARREDURA — 69 LINHAS (espelho 1:1 do inventário da AEP) ==========
    Cada item carrega: x (pergunta de campo) · r (dispositivo) · a (texto-modelo
    da linha CONFORME: "Perigo não identificado. …") · na (texto-modelo da
    justificativa N/A: "Não aplicável. …"). A observação do RT substitui o
    modelo; o modelo garante que nenhuma linha saia crua no documento.
    Linhas especiais: conc (concentradora de método) · med (medição) ·
    rem (remessa fixa).                                                     */
 {n:"1",t:"Mobiliário",sub:"NR-17 · 17.6 e 17.4.2 · linhas 1.1–1.18",tipo:"check",itens:[
   {d:"1.1",x:"1.1 Conjunto do mobiliário com regulagens que permitem adaptá-lo à antropometria do grupo e à natureza do trabalho",r:"17.6.1",
    a:"Mobiliário com regulagens que permitem a adaptação antropométrica (aspecto avaliado: mobiliário dos postos)",na:"Ausência de mobiliário no posto avaliado"},
   {d:"1.2",x:"1.2 Tarefa que comporta alternância sentado/em pé: posto planejado ou adaptado para favorecer a alternância",r:"17.6.2",
    a:"Posto planejado para alternância postural sentada e ortostática",na:"Tarefa que não comporta alternância entre as posições sentada e em pé"},
   {d:"1.3",x:"1.3 Altura e características da superfície compatíveis com a atividade, com a distância olhos–campo de trabalho e com a altura do assento",r:"17.6.3 “b”",
    a:"Altura da superfície compatível com a atividade e a distância visual; adequação antropométrica individual nos itens 1.8 e 1.13",na:"Ausência de trabalho manual em plano de trabalho"},
   {d:"1.4",x:"1.4 Área de trabalho dentro da zona de alcance manual e de fácil visualização",r:"17.6.3 “c”",
    a:"Área de trabalho na zona de alcance manual, com fácil visualização",na:"Ausência de trabalho manual em plano de trabalho"},
   {d:"1.5",x:"1.5 Trabalho sentado: espaço para pernas e pés sob o plano, com aproximação ao ponto de operação",r:"17.6.3 “d”",
    a:"Espaço livre para membros inferiores adequado; apoio plantar avaliado no item 1.8",na:"Ausência de trabalho na postura sentada"},
   {d:"1.6",x:"1.6 Trabalho em pé: espaço para os pés na base do plano de trabalho",r:"17.6.3 “e”",
    a:"Espaço para os pés na base do plano em postura ortostática",na:"Ausência de trabalho na postura em pé"},
   {d:"1.7",x:"1.7 Zona de alcance máximo restrita a ações eventuais (ou não eventuais conforme AET)",r:"17.6.3.1",
    a:"Zona de alcance máximo em uso eventual",na:"Ausência de área de trabalho na zona de alcance máximo"},
   {d:"1.8",x:"1.8 Planta dos pés completamente apoiada — no piso após ajuste do assento OU com apoio adequado fornecido",r:"17.6.4 c/c 17.6.3 “d”",
    a:"Planta dos pés completamente apoiada após ajuste do assento pela altura do cotovelo",na:"Ausência de trabalho na postura sentada"},
   {d:"1.9",x:"1.9 Encosto com forma adaptada ao corpo para proteção da região lombar",r:"17.6.6 “e”",
    a:"Encosto com forma adaptada ao corpo para proteção da região lombar",na:"Ausência de assento no posto"},
   {d:"1.10",x:"1.10 Atividades em pé: assentos COM ENCOSTO para descanso, utilizáveis nas pausas",r:"17.6.7 · 17.6.7.1",
    a:"Trabalho em pé com assento com encosto disponível para as pausas",na:"Ausência de trabalho na postura em pé"},
   {d:"1.11",x:"1.11 Mobiliário do posto secundário (balcão, bancada de apoio): regulagens/adequação antropométrica",r:"17.6.1",
    a:"Perigo não identificado (aspecto avaliado: mobiliário do posto secundário/balcão)",na:"Inexistente posto secundário ou balcão de atendimento"},
   {d:"1.12",x:"1.12 Pedais e comandos acionados pelos pés: posicionamento e dimensões de fácil alcance",r:"17.6.5 c/c 17.6.3",
    a:"Pedais e comandos de pé com posicionamento e dimensões de fácil alcance",na:"Ausência de acionamento com os pés no posto"},
   {d:"1.13",x:"1.13 LINHA CONCENTRADORA — sobrecarga muscular estática ou dinâmica de pescoço, tronco e membros (recebe a gradação de ROSA · RULA · REBA · OWAS · OCRA · Strain aplicados ao posto)",r:"17.4.2",conc:true},
   {d:"1.14",x:"1.14 Características dimensionais do plano sem amplitudes articulares excessivas ou posturas nocivas",r:"17.6.3 “a”",
    a:"Dimensionamento do plano de trabalho sem indução de amplitudes articulares excessivas",na:"Ausência de trabalho manual em plano de trabalho"},
   {d:"1.15",x:"1.15 Assento com altura ajustável à estatura e à natureza da função",r:"17.6.6 “a”",
    a:"Assento com altura ajustável à estatura do trabalhador",na:"Ausência de assento no posto"},
   {d:"1.16",x:"1.16 Sistemas de ajuste e manuseio do assento acessíveis",r:"17.6.6 “b”",
    a:"Sistemas de ajuste do assento acessíveis ao trabalhador",na:"Ausência de assento no posto"},
   {d:"1.17",x:"1.17 Base do assento com pouca ou nenhuma conformação",r:"17.6.6 “c”",
    a:"Base do assento com pouca conformação",na:"Ausência de assento no posto"},
   {d:"1.18",x:"1.18 Borda frontal do assento arredondada",r:"17.6.6 “d”",
    a:"Borda frontal do assento arredondada",na:"Ausência de assento no posto"},
 ]},
 {n:"2",t:"Máquinas, Equipamentos e Ferramentas",sub:"NR-17 · 17.7 · linhas 2.1–2.12",tipo:"check",itens:[
   {d:"2.1",x:"2.1 Trabalho com máquinas e equipamentos em consonância com a NR-12",r:"17.7.1",
    a:"Máquinas e equipamentos em consonância com a NR-12",na:"Ausência de máquinas e equipamentos abrangidos pela NR-12"},
   {d:"2.2",x:"2.2 Monitor: mobilidade para ajuste da tela à iluminação, proteção contra reflexos e corretos ângulos de visibilidade",r:"17.7.3.1",
    a:"Tela com mobilidade, proteção antirreflexo e ângulos de visibilidade",na:"Ausência de terminal de vídeo no posto"},
   {d:"2.3",x:"2.3 Equipamentos do posto informatizado ajustáveis às tarefas (teclado e mouse posicionáveis)",r:"17.7.3",
    a:"Equipamentos do posto informatizado ajustáveis às tarefas",na:"Ausência de processamento eletrônico de dados no posto"},
   {d:"2.4",x:"2.4 Computador portátil em uso não eventual: adaptação de teclado, mouse ou tela",r:"17.7.3.2",
    a:"Portátil com adaptação de teclado, mouse ou tela ao trabalhador",na:"Ausência de uso não eventual de computador portátil"},
   {d:"2.5",x:"2.5 Compatibilidade da superfície de trabalho com os equipamentos do posto",r:"17.6.3 “b”",
    a:"Perigo não identificado (aspecto avaliado: compatibilidade da superfície de trabalho com os equipamentos do posto)",na:"Ausência de equipamentos sobre o plano de trabalho"},
   {d:"2.6",x:"2.6 Equipamento/ferramenta pesada: dispositivo de sustentação ou medida equivalente",r:"17.7.4",
    a:"Sustentação adequada dos equipamentos e ferramentas de peso relevante",na:"Ausência de equipamento ou ferramenta manual com exigência de sustentação"},
   {d:"2.7",x:"2.7 Ferramenta sem compressão de palma/dedos em arestas ou quinas vivas; determinantes da vibração mão-braço controladas",r:"17.7.5 “b” · 17.4.3 “e”",
    a:"Ferramentas sem compressão de palma ou dedos; determinantes de vibração controladas",na:"Ausência de ferramenta manual e de exposição a vibração"},
   {d:"2.8",x:"2.8 Seleção das ferramentas: tipo, formato e textura da empunhadura adequados à tarefa e ao uso de luvas",r:"17.7.6",
    a:"Empunhadura adequada à tarefa e ao uso de luvas",na:"Ausência de ferramenta manual com exigência de empunhadura"},
   {d:"2.9",x:"2.9 Acionamento repetitivo de alta frequência (gatilho, pedal, teclado, mouse, scanner) com cadência imposta? → marcar família no Eixo 5. NÃO marcar quando predominam atividades cognitivas (exclusão ISO 11228-3)",r:"17.4.3 “d” c/c ISO 11228-3",
    a:"Frequência de movimentos de MMSS sem repetitividade de ciclo curto (filtro ISO 11228-3)",na:"Ausência de acionamento repetitivo na atividade"},
   {d:"2.10",x:"2.10 Painel de controle e comandos: acesso, manejo e visibilidade sem postura forçada",r:"17.7.2.1",
    a:"Painéis e comandos acessíveis e visíveis sem postura forçada",na:"Ausência de painel de controle ou comando de processo no posto"},
   {d:"2.11",x:"2.11 Componentes de interação (monitores, sinais, comandos) projetados para interação clara (requisito de FABRICANTE)",r:"17.7.2",
    a:"Componentes de interação com projeto adequado (c/c NR-12, 12.9.2)",na:"Requisito dirigido aos fabricantes de máquinas e equipamentos"},
   {d:"2.12",x:"2.12 Ferramentas com facilidade de uso e manuseio",r:"17.7.5 “a”",
    a:"Ferramentas de fácil uso e manuseio",na:"Ausência de ferramentas manuais na atividade"},
 ]},
 {n:"3",t:"Condições Ambientais de Conforto",sub:"NR-17 · 17.8 · linhas 3.1–3.11",tipo:"check",agentes:true,itens:[
   {d:"3.1",x:"3.1 Iluminação (natural/artificial, geral/suplementar) apropriada à natureza da atividade",r:"17.8.1",
    a:"Sistema de iluminação apropriado à natureza da atividade",na:"—"},
   {d:"3.2",x:"3.2 Sem ofuscamento, reflexos incômodos, sombras ou contrastes excessivos",r:"17.8.2",
    a:"Iluminação sem ofuscamento, reflexos, sombras ou contrastes excessivos",na:"—"},
   {d:"3.3",x:"3.3 Iluminância adequada à tarefa? Marque PI e MEÇA no app (NHO 11 — parâmetro único com 3.1/3.2)",p:"Iluminância adequada à natureza da tarefa",r:"17.8.3 c/c NHO 11 (2018)",flag:true,med:true},
   {d:"3.4",x:"3.4 Ruído de fundo compatível com a atenção e a comunicação? Marque PI e avalie no app de conforto (NBR 10152:2017 + 5 dB; subsidiário 65 dB(A))",p:"Ruído de fundo compatível com a atenção e a comunicação — conforto acústico",r:"17.8.4.1.1",flag:true,med:true},
   {d:"3.5",x:"3.5 Conforto térmico do posto: temperatura (18–25 °C climatizado), umidade e velocidade do ar? Marque PI e avalie no app",p:"Conforto térmico do posto: temperatura, velocidade do ar e umidade",r:"17.8.4.2",flag:true,med:true},
   {d:"3.6",x:"3.6 Agentes físicos como risco à SAÚDE: gradados no PGR/NR-09 — remessa registrada",r:"NR-01",rem:"Nocividade de agentes físicos remetida ao PGR (NR-09 e NR-15), por partição de escopo"},
   {d:"3.7",x:"3.7 Ausência de corrente de ar direta sobre o trabalhador",r:"17.8.4.2.1",
    a:"Ausência de corrente de ar direta sobre o trabalhador",na:"Ambiente sem sistema de ventilação/climatização dirigida"},
   {d:"3.8",x:"3.8 Atividade com solicitação intelectual e atenção constantes: medidas de conforto (acústico e térmico) implementadas",r:"17.8.4",
    a:"Medidas de conforto acústico e térmico implementadas para a atividade de solicitação intelectual",na:"Atividade sem solicitação intelectual e atenção constantes"},
   {d:"3.9",x:"3.9 Medidas de controle do ruído no ambiente interno",r:"17.8.4.1",
    a:"Medidas de controle de ruído implementadas no ambiente",na:"Ausência de fontes de ruído relevantes no ambiente"},
   {d:"3.10",x:"3.10 Ausência de norma técnica oficial: aplica-se o subsidiário de 65 dB(A)",r:"17.8.4.1.2",
    a:"Aplicado o nível subsidiário de 65 dB(A) na ausência de norma técnica",na:"Existente norma técnica oficial (NBR 10152:2017), aplicando-se o item 17.8.4.1.1"},
   {d:"3.11",x:"3.11 Normativa específica de conforto com ressalva do 17.8.5",r:"17.8.5",
    a:"Atendida a normativa específica aplicável",na:"Inexistente normativa específica com a ressalva prevista no item 17.8.5"},
 ]},
 {n:"4",t:"Organização do Trabalho",sub:"NR-17 · 17.4 · linhas 4.1–4.20",tipo:"check",dados:true,itens:[
   {d:"4.1",x:"4.1 Normas de produção com meta quantitativa: compatíveis? (registrar meta e produção real)",r:"17.4.1 “a”",
    a:"Normas de produção compatíveis com a capacidade dos trabalhadores",na:"Ausência de norma de produção com meta quantitativa aferida"},
   {d:"4.2",x:"4.2 Modo operatório (quando aplicável) sem indução de posturas extremas ou nocivas",r:"17.4.1 “b” c/c 17.4.3 “a”",
    a:"Modo operatório sem indução de posturas extremas ou nocivas",na:"Ausência de modo operatório prescrito"},
   {d:"4.3",x:"4.3 Exigência de tempo e ritmo: tempo-padrão prescrito ou cadência heterodeterminada por meio técnico?",r:"17.4.1 “c”/“d”",
    a:"Inexistentes tempo-padrão prescrito e cadência heterodeterminada por meio técnico; exigência de tempo e ritmo reais nos itens 4.6, 4.8 e 4.9",na:"—"},
   {d:"4.4",x:"4.4 Conteúdo das tarefas e meios técnicos: monotonia/repetitividade; variação entre tarefas possível",r:"17.4.1 “e” c/c 17.4.3.1 “b”",
    a:"Conteúdo das tarefas e meios técnicos adequados, com variação entre tarefas",na:"—"},
   {d:"4.5",x:"4.5 Pausas para recuperação psicofisiológica, computadas como trabalho efetivo (DEPENDE do caput 17.4.3)",r:"17.4.3.1 “a”",
    a:"Pausas implementadas e computadas como tempo de trabalho efetivo",na:"Rol de medidas condicionado ao item 17.4.3, não caracterizado (item 4.11); pausas tratadas como medida do item 17.4.2 na linha 1.13 e no plano de ação"},
   {d:"4.6",x:"4.6 Tempo disponível compatível com a execução, sem pressão temporal",r:"17.4.1 “c”",
    a:"Tempo disponível compatível com a execução, sem pressão temporal",na:"—"},
   {d:"4.7",x:"4.7 Percepções sobre a relação de trabalho → REMESSA à AEP de Fatores de Risco Psicossociais",r:"17.4.1",rem:"Remessa à AEP de Fatores de Risco Psicossociais"},
   {d:"4.8",x:"4.8 Ritmo autorregulado, pautado pela demanda, sem heterodeterminação técnica",r:"17.4.1 “d”",
    a:"Ritmo autorregulado, pautado pela demanda, sem heterodeterminação técnica",na:"—"},
   {d:"4.9",x:"4.9 Margem de manobra temporal preservada (o trabalhador gerencia a ordem e o momento das tarefas)",r:"17.4.1 “d”",
    a:"Margem de manobra temporal preservada",na:"—"},
   {d:"4.10",x:"4.10 Exigência cognitiva compatível com a atividade (atenção contínua não imposta de forma contínua e repetitiva)",r:"17.4.1 “f” · 17.4.3 “f”",
    a:"Exigência cognitiva compatível com a atividade",na:"—"},
   {d:"4.11",x:"4.11 Tarefas com exposição contínua e repetitiva: 2 ou mais medidas de prevenção implementadas (DEPENDE do caput 17.4.3)",r:"17.4.3.1",
    a:"Duas ou mais medidas de prevenção implementadas para a exposição repetitiva",na:"Hipóteses do item 17.4.3 não caracterizadas (itens 2.9, 4.2, 4.17, 4.18 e 4.10); pausas e alternância tratadas pelo item 17.4.2"},
   {d:"4.12",x:"4.12 Pausas fora do posto e sem aumento da cadência para compensar (DEPENDE do caput 17.4.3)",r:"17.4.3.2",
    a:"Pausas usufruídas fora do posto, sem aumento de cadência",na:"Inexistente regime de pausas a avaliar"},
   {d:"4.13",x:"4.13 Saída do posto para necessidades fisiológicas a qualquer momento, independentemente das pausas (comando AUTÔNOMO)",r:"17.4.3.3 c/c NR-24, 24.9.8",
    a:"Saída dos postos assegurada para necessidades fisiológicas",na:"—"},
   {d:"4.14",x:"4.14 Sistema de avaliação de desempenho vinculado a remuneração/vantagens considera a saúde",r:"17.4.4",
    a:"Avaliação de desempenho com consideração das repercussões sobre a saúde",na:"Ausência de sistema de avaliação de desempenho vinculado à remuneração"},
   {d:"4.15",x:"4.15 Superiores hierárquicos orientados: atribuições claras, diálogo, trabalho em equipe, tratamento respeitoso",r:"17.4.7 · 17.4.7.1",
    a:"Orientação do superior hierárquico direto implementada",na:"Organização com até 10 empregados (dispensa do 17.4.7.1)"},
   {d:"4.16",x:"4.16 Espaços de trabalho e circulação suficientes para livre movimentação corporal",r:"17.4.6",
    a:"Espaços de trabalho e circulação dimensionados à livre movimentação corporal",na:"—"},
   {d:"4.17",x:"4.17 Atividade sem movimentos bruscos de impacto dos membros superiores",r:"17.4.1 c/c 17.4.3 “b”",
    a:"Atividade sem movimentos bruscos de impacto de MMSS",na:"—"},
   {d:"4.18",x:"4.18 Atividade sem exigência de uso excessivo de força muscular",r:"17.4.3 “c”",
    a:"Atividade sem exigência de uso excessivo de força muscular",na:"—"},
   {d:"4.19",x:"4.19 Impossibilidade das alternativas “c”/“d” do 17.4.3.1: pausas e alternância obrigatórias (DEPENDE do caput 17.4.3)",r:"17.4.3.1.1",
    a:"Pausas e alternância adotadas ante a impossibilidade das demais alternativas",na:"Obrigatoriedade condicionada ao item 17.4.3, não caracterizado (item 4.11)"},
   {d:"4.20",x:"4.20 Concepção do posto considera fatores organizacionais/ambientais e facilita a alternância postural",r:"17.4.5",
    a:"Concepção do posto com facilitação da alternância postural",na:"—"},
 ]},
 {n:"T",kp:"T5_",t:"Triagem F · D · Fo (biomecânica)",sub:"Alimenta a Dimensão 5 e os métodos do 17.4.2/17.5",tipo:"triagem",familias:[
   {f:"Levantar / transportar / despejar cargas",m:"NIOSH · NBR ISO 11228-1",app:"niosh.html"},
   {f:"Empurrar / puxar (carrinhos, paleteiras)",m:"Liberty Mutual / KIM-PP · 11228-2"},
   {f:"Movimentos repetitivos de MMSS",m:"OCRA Checklist · 11228-3"},
   {f:"Posturas mantidas / forçadas (picos)",m:"REBA / RULA · ISO 11226",app:"reba.html",app2:"rula.html"},
   {f:"Postura variável ao longo do turno",m:"OWAS · REBA nos picos",app:"owas.html",app2:"reba.html"},
   {f:"Posto informatizado",m:"ROSA",app:"rosa.html"},
 ]},
 {n:"5",t:"Levantamento, transporte e descarga de cargas",sub:"NR-17 · 17.5 · linhas 5.1–5.7 (alimentadas pela Triagem F·D·Fo)",tipo:"check",itens:[
   {d:"5.1",x:"5.1 Transporte manual sem peso suscetível de comprometer saúde ou segurança (linha concentradora de NIOSH · KIM-LHC · LiFFT quando disparados)",r:"17.5.1",conc5:true,
    a:"Manuseio eventual de carga de baixa massa",na:"Ausência de levantamento ou transporte manual de cargas na atividade"},
   {d:"5.2",x:"5.2 Carga reduzida para trabalhadora mulher e trabalhador menor",r:"17.5.1.1",
    a:"Massa manuseada compatível com o limite reduzido aplicável",na:"Ausência de trabalhadora mulher e de trabalhador menor no GHE, ou ausência de manuseio de cargas"},
   {d:"5.3",x:"5.3 Levantamento NÃO eventual: locais de pega e depósito sem flexões/rotações excessivas; cargas próximas ao corpo",r:"17.5.2",
    a:"Locais de pega e depósito organizados, sem posturas forçadas",na:"Manuseio manual de cargas em caráter eventual"},
   {d:"5.4",x:"5.4 VEDADO levantamento não eventual com alcance horizontal da pega acima de 60 cm (MEDIR COM TRENA)",r:"17.5.2.1",
    a:"Alcance horizontal de pega dentro do limite de 60 cm",na:"Levantamento de cargas de caráter eventual"},
   {d:"5.5",x:"5.5 Transporte por impulsão ou tração: carga, frequência, pega e distância compatíveis (linha concentradora de KIM-PP quando disparado)",r:"17.5.3",conc5:true,
    a:"Transporte por impulsão/tração com carga, frequência, pega e distância compatíveis",na:"Ausência de transporte por impulsão ou tração"},
   {d:"5.6",x:"5.6 Transporte manual não eventual: medida(s) de prevenção do 17.5.4 e orientação do 17.5.5",r:"17.5.4 · 17.5.5",
    a:"Medidas de prevenção implementadas e trabalhadores orientados",na:"Movimentação manual de cargas de caráter eventual"},
   {d:"5.7",x:"5.7 Ausência de levantamento, transporte ou movimentação manual de PESSOAS",r:"17.5.6",
    a:"Sem movimentação manual de pessoas na atividade",na:"Ausência de levantamento, transporte ou movimentação manual de pessoas"},
 ]},
 {n:"6",t:"Fatores Psicossociais",sub:"NR-01 c/c Portaria MTE 1.419/2024",tipo:"check",itens:[
   {x:"Instrumento psicossocial ErgoCampo aplicado (18 dimensões · P75 → IE)",r:"N ≥ 3 · anonimato ok"},
   {x:"N < 3: agrupamento interfuncional OU abordagem qualitativa (IEq) registrada",r:"Regra ErgoCampo"},
   {x:"Comportamentos ofensivos: canal de denúncia verificado; regra própria aplicada",r:"Lei 14.457/2022"},
   {x:"Verbalizações registradas na ficha (citação fiel, sem identificação)",r:"17.3.8 c/c LGPD · registro: 17.3.1.2.1"},
 ]},
 {n:"A1",t:"Anexo I · Operador de Checkout",sub:"Só se o GHE for caixa de supermercado · numeração por seção (confira na cópia oficial)",tipo:"check",opcional:true,itens:[
   {x:"Posto atende às medidas antropométricas de 90% dos trabalhadores, compatibilizando visão e manipulação",r:"An.I · Posto a"},
   {x:"Assegura postura confortável sentado E em pé, com boa posição dos membros superiores e inferiores nas duas situações",r:"An.I · Posto b"},
   {x:"Respeita ângulos-limite e trajetórias naturais dos movimentos; evita flexão e torção do tronco",r:"An.I · Posto c"},
   {x:"Espaço adequado para livre movimentação e para a cadeira, permitindo alternância sentado/em pé",r:"An.I · Posto d"},
   {x:"Cadeira com assento e encosto de apoio lombar, estofamento de densidade adequada, ajustável à estatura",r:"An.I · Posto e"},
   {x:"Apoio para os pés, independente da cadeira",r:"An.I · Posto f"},
   {x:"Esteira eletromecânica presente em checkout de 2,70 m ou mais de comprimento",r:"An.I · Posto g"},
   {x:"Sistema de comunicação com pessoal de apoio e supervisão",r:"An.I · Posto h"},
   {x:"Mobiliário sem quinas vivas ou rebarbas; fixações (pregos/rebites/parafusos) sem risco de acidente",r:"An.I · Posto i"},
   {x:"Equipamentos favorecem os movimentos sem força/pressão/preensão/flexão/extensão/torção excessivas",r:"An.I · Equip. a"},
   {x:"Equipamentos posicionados dentro do alcance manual e visual do operador",r:"An.I · Equip. b"},
   {x:"Proteção contra acidentes mecânicos e elétricos no checkout; equipamentos em bom funcionamento",r:"An.I · Equip. c/d"},
   {x:"Iluminação, ruído e conforto térmico conforme NR-17; proteção contra outros riscos químicos/físicos",r:"An.I · Ambiente a"},
   {x:"Proteção contra correntes de ar, vento ou grandes variações climáticas, quando necessário",r:"An.I · Ambiente b"},
   {x:"Superfícies opacas que evitem reflexos incômodos no campo visual",r:"An.I · Ambiente c"},
   {x:"Medidas contra uso de força muscular excessiva na manipulação (embalagens, tecnologia, código alternativo, pessoal auxiliar)",r:"An.I · Manip. 1"},
   {x:"Mecanismos auxiliares para mercadorias de grande volume ou excesso de peso",r:"An.I · Manip. 2"},
   {x:"Ensacamento não incorporado ao ciclo: ao menos 1 ensacador a cada 3 checkouts, ou ensacamento facilitado ao cliente",r:"An.I · Manip. 3"},
   {x:"Pesagem só se: balança frontal e próxima, nivelada, continuidade (até 2 cm), teclado a no máx. 45 cm da borda interna, código de até 8 dígitos",r:"An.I · Manip. 4"},
   {x:"Atendimento a idoso/gestante/PcD/incapacidade momentânea: pessoal auxiliar quando o operador solicitar",r:"An.I · Manip. 5"},
   {x:"Nº de checkouts abertos e de operadores compatível com o fluxo (apoio/substituição, filas únicas, caixas especiais, pausas, rodízio)",r:"An.I · Organiz. 1"},
   {x:"Saídas do posto para necessidades fisiológicas a qualquer momento (mediante comunicação)",r:"An.I · Organiz. 2"},
   {x:"Vedada avaliação de desempenho por nº de mercadorias/compras para remuneração ou premiação",r:"An.I · Organiz. 3"},
   {x:"Operador não executa tarefa de segurança patrimonial; apenas verifica as mercadorias",r:"An.I · Organiz. 4"},
   {x:"Crachá de identificação com nome/sobrenome escolhido pelo próprio trabalhador",r:"An.I · Psicoss. 1"},
   {x:"Vedado obrigar vestimenta, propaganda ou maquiagem temática que cause constrangimento",r:"An.I · Psicoss. 2"},
   {x:"Treinamento de no mín. 2 h até o 30º dia de admissão, reciclagem anual (2 h), na jornada, com material didático",r:"An.I · Formação"},
   {x:"Trabalhadores informados com antecedência sobre mudanças no processo de trabalho",r:"An.I · Formação"},
 ]},
 {n:"A2",t:"Anexo II · Teleatendimento / Telemarketing",sub:"Só se o GHE for call center · numeração por seção (confira na cópia oficial)",tipo:"check",opcional:true,itens:[
   {x:"Monitor e teclado em superfícies com regulagem independente (ou superfície única com regulagem vertical de ao menos 26 cm)",r:"An.II · Mobil. a/b"},
   {x:"Bancada: profundidade mín. 75 cm (sem consulta) ou 90 cm (com consulta); largura 90/100 cm; alcance manual até 65 cm por lado",r:"An.II · Mobil. c/d"},
   {x:"Plano de trabalho com bordas arredondadas",r:"An.II · Mobil. e"},
   {x:"Superfícies reguláveis em altura (intervalo mínimo de 13 cm), permitindo apoio das plantas dos pés no piso",r:"An.II · Mobil. f"},
   {x:"Mouse apoiado na mesma superfície do teclado, em área de fácil alcance",r:"An.II · Mobil. g"},
   {x:"Espaço sob a superfície: profundidade livre de ao menos 45 cm nos joelhos e 70 cm nos pés",r:"An.II · Mobil. h"},
   {x:"Apoio para os pés quando não alcançam o piso, ajustável, inclinável e antiderrapante",r:"An.II · Mobil. i"},
   {x:"Cadeira: 5 pés com rodízios; estofamento 40–50 kg/m³; altura 37–50 cm; profundidade 38–46 cm; encosto ajustável com apoio lombar; braços reguláveis 20–25 cm",r:"An.II · Mobil. j"},
   {x:"Headset individual, fornecido gratuitamente, permite alternar a orelha; higienizado e substituído quando com defeito/desgaste",r:"An.II · Equip. 1"},
   {x:"Headset com ajuste individual do volume e proteção contra choques acústicos e ruídos de alta intensidade",r:"An.II · Equip. 1.3"},
   {x:"Monitor frontal, com regulagem da tela à iluminação do ambiente, sem reflexos incômodos",r:"An.II · Equip. 3"},
   {x:"Novo método/dispositivo tecnológico precedido de análise ergonômica prévia, com capacitação e adaptação",r:"An.II · Equip. 4"},
   {x:"Ruído conforme NBR 10152: até 65 dB(A) e curva NC não superior a 60 dB",r:"An.II · Ambiente a"},
   {x:"Índice de temperatura efetiva entre 20 e 23 °C",r:"An.II · Ambiente b"},
   {x:"Velocidade do ar não superior a 0,75 m/s",r:"An.II · Ambiente c"},
   {x:"Umidade relativa do ar não inferior a 40%",r:"An.II · Ambiente d"},
   {x:"Qualidade do ar interior (ANVISA RE-9 / Portaria MS 3.523); climatização homogênea; documentação disponível à fiscalização",r:"An.II · Ambiente e"},
   {x:"Sem atividade em domingos/feriados sem autorização; ao menos um repouso semanal coincidente com domingo por mês",r:"An.II · Organiz. 1"},
   {x:"Tempo efetivo de teleatendimento de no máx. 6 h/dia (pausas incluídas) e 36 h/semana",r:"An.II · Organiz. tempo"},
   {x:"Duas pausas de 10 min contínuos, fora do posto, após os primeiros e antes dos últimos 60 min de trabalho",r:"An.II · Organiz. pausas"},
   {x:"Intervalo de repouso/alimentação de 20 min (jornada de 6 h); até 4 h efetivas: 1 pausa de 10 min",r:"An.II · Organiz. intervalo"},
   {x:"Pausas registradas (impresso/eletrônico), disponíveis à fiscalização e ao próprio trabalhador",r:"An.II · Organiz. registro"},
   {x:"Pausa garantida logo após atendimento com ameaça, abuso verbal, agressão ou especialmente desgastante",r:"An.II · Organiz. acolhimento"},
   {x:"Saída do posto para necessidades fisiológicas a qualquer momento; alternância de postura permitida",r:"An.II · Organiz. fisiológicas"},
   {x:"Tempo de atualização de conhecimento e de ajuste do posto contado como jornada normal",r:"An.II · Organiz. jornada"},
   {x:"Monitoramento (mensagens, sinais, tempo de ligação, filas) não usado para acelerar o trabalho; disponível ao operador a seu critério",r:"An.II · Organiz. monitor."},
   {x:"Vedado exigir observância estrita do script; não imputar ao operador interrupções alheias à sua conduta",r:"An.II · Organiz. script"},
   {x:"Monitoramento por escuta/gravação de ligações somente com conhecimento do operador",r:"An.II · Organiz. escuta"},
   {x:"Vedado assédio moral: competição abusiva, adereços/fantasias punitivos, exposição pública das avaliações",r:"An.II · Organiz. assédio"},
   {x:"Diálogos não exigem que o operador forneça o sobrenome ao cliente",r:"An.II · Organiz. privacidade"},
   {x:"Capacitação: 4 h na admissão e reciclagem a cada 6 meses, na jornada, com material didático impresso",r:"An.II · Capacitação"},
   {x:"Condições sanitárias e de conforto: sanitários por sexo, local para lanche, armários com chave; água potável (NR-24)",r:"An.II · Sanitárias"},
   {x:"Ambientes de descanso fora do posto, com assentos, água potável e instalações sanitárias",r:"An.II · Sanitárias descanso"},
   {x:"PCMSO reconhece os riscos da AET; vigilância epidemiológica; saúde vocal (micropausas, água, redução de ruído)",r:"An.II · Saúde"},
   {x:"Notificação de doenças relacionadas ao trabalho por CAT",r:"An.II · Saúde CAT"},
   {x:"Mobiliário e condições adaptados para pessoas com deficiência e medidas antropométricas não atendidas",r:"An.II · PcD"},
 ]},
  {n:"F",t:"Fechamento e Encaminhamentos",sub:"Síntese da varredura",tipo:"check",itens:[
   {x:"Todos os itens dos 6 eixos receberam resultado (nenhum campo em branco)",r:"1.5.4.4 NR-01"},
   {x:"Itens PI listados para a matriz de risco do GHE (método no Quadro 8)",r:"Quadro 8"},
   {x:"Fotos/vídeos e verbalizações coletados e referenciados",r:"Anexo de evidências"},
   {x:"Gatilho de AET identificado? (17.3.2 “a”–“d”) — registrar alínea e motivo",r:"17.3.2"},
   {x:"Critério de agrupamento do GHE confirmado em campo (ou exclusão registrada)",r:"1.5.4.3.1"},
   {x:"Trabalhadores CONSULTADOS durante a avaliação (participação efetiva)",r:"17.3.8"},
   {x:"Restituição dos resultados aos trabalhadores agendada ou realizada; comunicação registrada",r:"17.3.8 c/c 1.5.3.3 “c”"},
 ]},
];

  function eixoAtivado(ghe,E){ if(!ghe||!ghe.resp)return false;
    if(E.tipo==='triagem'){const kp=E.kp||('T'+E.n+'_');return E.familias.some((f,i)=>{const s=ghe.resp[kp+i];return s&&(s.F||s.D||s.Fo||s.obs);});}
    return E.itens.some((it,i)=>{const s=ghe.resp[E.n+'_'+i];return s&&s.v;});
  }

  /* ---------- gatilhos a partir da varredura ----------
     Lê as respostas da ficha (ghe.resp):
       Eixo 3 · item 2 (MEDIR iluminância)  → app.html
       Eixo 3 · itens 3 e 4 (ruído / temperatura) → conforto.html
       Eixo 5 · família 0 (levantar/transportar, F/D/Fo) → niosh.html
       Eixo 5 · qualquer família marcada → corlett.html (mapa de dor)
       Demais famílias → métodos externos (OCRA, REBA/OWAS, ROSA…)   */
  function gatilhos(ghe){
    const r=ghe.resp||{}, res=ghe.resultados||{};
    const pi=k=>{const s=r[k];return !!(s&&s.v==='PI');};
    const fam=k=>{const s=r[k];return !!(s&&(s.F||s.D||s.Fo));};
    const qualquerFam=[0,1,2,3,4,5].some(i=>fam('T5_'+i));
    // Posto informatizado detectado: itens de monitor/teclado/notebook (eixo 2) respondidos e aplicáveis
    const INFO=['2_1','2_2','2_3'];   // 2.2 monitor · 2.3 teclado/mouse · 2.4 portátil
    const postoInfo=INFO.some(k=>{const s=r[k];return s&&s.v&&s.v!=='NA';});
    // PI em mobiliário (eixo 1, qualquer item) ou nos itens de informática do eixo 2
    const eixo1=EIXOS.find(E=>E.n==='1');
    const piMob=eixo1?eixo1.itens.some((_,i)=>pi('1_'+i)):false;
    const piInfo=INFO.some(pi);
    // ROSA dispara pela triagem (T5_5) OU automaticamente para TODO posto
    // informatizado — a avaliação de posto administrativo não depende de PI prévio
    // na varredura (mobiliário pode estar OK e o posto pontuar mal por duração/monitor).
    const rosaAuto=postoInfo;
    const rosaComPI=postoInfo&&(piMob||piInfo);  // subconjunto: informatizado COM PI (para o texto do alerta)
    // NASA-TLX só dispara de NÃO CONFORMIDADE: PI no eixo 4 (organização do
    // trabalho — 17.4.1, inclusive aspectos cognitivos "f"). Nunca incondicional.
    const eixo4=EIXOS.find(E=>E.n==='4');
    const piOrg=eixo4?eixo4.itens.some((_,i)=>pi('4_'+i)):false;
    const piListaDe=(E,pref)=>E?E.itens.map((it,i)=>pi(pref+i)?(it.x||'').split(' ')[0]:null).filter(Boolean).join(', '):'';
    // Alertas de coerência da triagem
    const alertas=[];
    if(rosaComPI&&!fam('T5_5')) alertas.push('ROSA acionado: posto informatizado com PI de mobiliário/equipamento (17.6/17.7). Confirme também a família correspondente no eixo 5.');
    else if(rosaAuto&&!fam('T5_5')) alertas.push('ROSA acionado automaticamente: todo posto informatizado é avaliado por ROSA (cadeira, monitor, teclado/mouse, telefone e duração), ainda que o mobiliário esteja conforme na varredura.');
    if(piMob&&!postoInfo&&!qualquerFam) alertas.push('Há PI de mobiliário (eixo 1) sem nenhuma família biomecânica marcada no eixo 5 — confira a triagem F·D·Fo (postura mantida? repetição?) antes de encerrar o GHE.');
    const G=[
      {id:'iluminancia',nome:'Iluminância (NHO 11)',href:'app.html',ativo:pi('3_0')||pi('3_1')||pi('3_2'),feito:arr(res,'iluminancia').length>0,
       motivo:(pi('3_0')||pi('3_1')||pi('3_2'))?('PI em iluminação/ofuscamento/iluminância (itens 3.1–3.3 — parâmetro único · 17.8.1/17.8.2/17.8.3)'):''},
      {id:'conforto',nome:'Conforto — calor e ruído (NR-17)',href:'conforto.html',ativo:pi('3_3')||pi('3_4'),feito:!!res.conforto},
      {id:'niosh',nome:'NIOSH — levantamento de carga',href:'niosh.html',ativo:fam('T5_0'),feito:arr(res,'niosh').length>0},
      {id:'lifft',nome:'LiFFT — carga cumulativa (dia variável)',href:'lifft.html',ativo:fam('T5_0'),feito:arr(res,'lifft').length>0},
      {id:'kimlhc',nome:'KIM-LHC — levantar/segurar/carregar',href:'kim-lhc.html',ativo:fam('T5_0'),feito:arr(res,'kimlhc').length>0},
      {id:'kimpp',nome:'KIM-PP — empurrar/puxar',href:'kim-pp.html',ativo:fam('T5_1'),feito:arr(res,'kimpp').length>0},
      {id:'strain',nome:'Strain Index — esforço de mão/punho',href:'strain.html',ativo:fam('T5_2'),feito:arr(res,'strain').length>0},
      {id:'ocra',nome:'OCRA Checklist — repetitivos MMSS',href:'ocra.html',ativo:fam('T5_2'),feito:arr(res,'ocra').length>0},
      {id:'duet',nome:'DUET — carga cumulativa de punho/mão',href:'duet.html',ativo:fam('T5_2'),feito:arr(res,'duet').length>0},
      {id:'reba',nome:'REBA — postura de corpo inteiro',href:'reba.html',ativo:fam('T5_3')||fam('T5_4'),feito:arr(res,'reba').length>0},
      {id:'owas',nome:'OWAS — postura ao longo do turno',href:'owas.html',ativo:fam('T5_4'),feito:arr(res,'owas').length>0},
      {id:'rula',nome:'RULA — postura de MMSS / bancada',href:'rula.html',ativo:fam('T5_3'),feito:arr(res,'rula').length>0},
      {id:'shoulder',nome:'Shoulder Tool — carga cumulativa de ombro',href:'shoulder.html',ativo:fam('T5_3'),feito:arr(res,'shoulder').length>0},
      {id:'rosa',nome:'ROSA — posto administrativo',href:'rosa.html',ativo:fam('T5_5')||rosaAuto,feito:arr(res,'rosa').length>0,
       motivo:fam('T5_5')?'família 5.6 marcada na triagem':(rosaComPI?('posto informatizado com PI de mobiliário/equipamento ('+(piListaDe(eixo1,'1_')||'eixo 2')+')'):(rosaAuto?'posto informatizado (avaliação de posto administrativo — cadeira, monitor, teclado/mouse, duração)':''))},
      {id:'corlett',nome:'Corlett — mapa de desconforto',href:'corlett.html',ativo:qualquerFam,feito:!!res.corlett,
       motivo:qualquerFam?'família biomecânica marcada no eixo 5':''},
      {id:'nasatlx',nome:'NASA-TLX — carga mental (posto)',href:'nasatlx.html',ativo:piOrg,feito:arr(res,'nasatlx').length>0,
       motivo:piOrg?('PI na organização do trabalho (itens '+piListaDe(eixo4,'4_')+' — 17.4.1)'):''},
    ];
    // motivos padrão para os gatilhos de triagem/itens (transparência: por que disparou)
    const MOTIVO_PADRAO={iluminancia:'PI no item 3.3 (iluminância)',conforto:'PI em conforto acústico/térmico (3.4/3.5)',
      niosh:'família 5.1 (levantar) marcada',lifft:'família 5.1 (levantar) marcada',kimlhc:'família 5.1 (levantar) marcada',
      kimpp:'família 5.2 (empurrar/puxar) marcada',strain:'família 5.3 (repetitivos) marcada',ocra:'família 5.3 (repetitivos) marcada',
      duet:'família 5.3 (repetitivos) marcada',reba:'família 5.4/5.5 (postura) marcada',owas:'família 5.5 (postura mantida) marcada',
      rula:'família 5.4 (postura MMSS) marcada',shoulder:'família 5.4 (postura MMSS) marcada'};
    G.forEach(x=>{ if(x.ativo&&!x.motivo) x.motivo=MOTIVO_PADRAO[x.id]||'não conformidade na varredura'; });
    const Gat=G.filter(x=>metodoAtivo(x.id)); // ITEM 2 OS: desativados fora dos gatilhos
    const EXT=[];
    const externos=EXT.filter(([k])=>fam(k)).map(([,txt])=>txt);
    return {lista:Gat, externos:externos, alertas:alertas,
      pendentes:Gat.filter(x=>x.ativo&&!x.feito).length,
      concluidos:Gat.filter(x=>x.ativo&&x.feito).length};
  }

  /* ---------- métodos biomecânicos (moeda comum: IE 1–5) ---------- */
  const METODOS=[['kimlhc','KIM-LHC'],['kimpp','KIM-PP'],['strain','Strain Index'],['ocra','OCRA'],['duet','DUET'],['lifft','LiFFT'],['reba','REBA'],['rula','RULA'],['owas','OWAS'],['shoulder','Shoulder Tool'],['nasatlx','NASA-TLX'],['rosa','ROSA']];
  function metodosDoGhe(ghe){
    const res=ghe.resultados||{}, out=[];
    METODOS.forEach(([id,nome])=>{ if(!metodoAtivo(id)) return; arr(res,id).forEach(r=>out.push({id,nome,tarefa:r.tarefa,ie:+r.ie||null,risco:r.risco||'',veredito:r.veredito||'',quando:r.quando,segS:r.segS||null,segDom:r.segDom||null,segJust:r.segJust||null,segKeyQ9:r.segKeyQ9||null})); });
    return out;
  }

  /* ---------- veredito global do GHE ---------- */
  function veredito(ghe){
    const vr=ghe.varreduraResumo, res=ghe.resultados||{};
    const naoConf=[];
    if(vr&&vr.pi>0) naoConf.push('varredura: '+vr.pi+' PI');
    arr(res,'iluminancia').forEach(r=>{ if(/NÃO/i.test(r.veredito||'')) naoConf.push('iluminância'+(r.ambiente?' ('+r.ambiente+')':'')); });
    if(res.conforto&&/NÃO/i.test(res.conforto.global||'')) naoConf.push('conforto');
    arr(res,'niosh').forEach(n=>{
      const inv=n.inviavel||n.il===Infinity||/INVI/i.test(n.veredito||'');
      if(inv) naoConf.push('NIOSH: tarefa inviável');
      else if(n.il!=null&&n.il>1) naoConf.push('NIOSH IL '+n.il.toFixed(2));
    });
    metodosDoGhe(ghe).forEach(m=>{ if(m.ie!=null&&m.ie>=4) naoConf.push(m.nome+' IE '+m.ie+(m.tarefa&&m.tarefa!=='—'?' ('+m.tarefa+')':'')); });
    const semDados=!vr&&!arr(res,'iluminancia').length&&!res.conforto&&!arr(res,'niosh').length&&!res.corlett&&!metodosDoGhe(ghe).length;
    return {semDados:semDados, conforme:naoConf.length===0, motivos:naoConf};
  }

  /* ---------- sugestão técnica de AET (17.3.2) — motor de regras ----------
     Analisa os dados registrados e devolve uma SUGESTÃO automática.
     Não substitui o julgamento do responsável técnico. */
  /* ---------- paleta ÚNICA da régua (Quadro 4) — campo-dono ----------
     PC1 Aceitável=azul · PC2 Baixo=verde · PC3 Moderado=amarelo ·
     PC4 Crítico=vermelho · PC5 Inaceitável=preto. Toda tela e todo
     documento DEVEM colorir classe PC por aqui. */
  // Cores da régua: PC1 Aceitável AZUL · PC2 Baixo VERDE · PC3 Moderado
  // AMARELO · PC4 Crítico VERMELHO · PC5 Inaceitável PRETO.
  // solid/fg = célula de classe (fundo cheio, sem pastel — "vermelho pastel é rosa").
  const PC_PAL={
    PC1:{c:'#1f5fbf',bg:'#dce8fb',solid:'#1f5fbf',fg:'#ffffff'},
    PC2:{c:'#0f7a4d',bg:'#dff0e6',solid:'#0f7a4d',fg:'#ffffff'},
    PC3:{c:'#9a7a10',bg:'#fbf3d0',solid:'#f2c419',fg:'#1b2431'},
    PC4:{c:'#b4232a',bg:'#f8dcdc',solid:'#b4232a',fg:'#ffffff'},
    PC5:{c:'#111111',bg:'#d9d9d9',solid:'#111111',fg:'#ffffff'}
  };
  function pcCor(pc){ return PC_PAL[pc]||{c:'#61707f',bg:'#eceff2',solid:'#8a97a5',fg:'#ffffff'}; }

  /* ---------- DECISÃO DE AET — fonte única (campo-dono) ----------
     NR-17, item 17.3.2: a AET é devida quando ocorrer QUALQUER das alíneas:
       a) necessidade de avaliação mais aprofundada da situação;
       b) inadequações ou insuficiência das ações adotadas;
       c) sugerida pelo PCMSO (com 1.5.5.1.1 "c" da NR-01);
       d) causa nas condições de trabalho em análise de acidentes/doenças (PGR).
     17.3.4/17.3.4.1: ME/EPP grau de risco 1-2 e MEI ficam dispensados da AET
     pelas alíneas "a"/"b" (recomendação técnica apenas), mas OBRIGADOS por
     "c" e "d". A AEP é sempre obrigatória (Manual NR-01, Quadro 14).
     As alíneas "c" e "d" são fatos externos aos dados de campo → o RT as
     declara no inventário (flags), e esta função as incorpora à decisão. */
  function sugestaoAET(ghe){
    const res=ghe.resultados||{}, vr=ghe.varreduraResumo;
    const mets=metodosDoGhe(ghe), motivos=[];
    const inv=ghe.inv||{};
    const porte=(proj().porte)||'geral';           // geral | me_epp_12 | mei
    const dispensadoAB = porte==='me_epp_12'||porte==='mei';

    // ===== alínea "a" — necessidade de avaliação mais aprofundada =====
    let INV=null; try{ INV=montarInventario(ghe.id); }catch(e){}
    if(INV&&INV.segmentos){
      INV.segmentos.forEach(sg=>{
        if(sg.tipo==='nc') return;   // 4.8: risco evidente não é hipótese de AET (só 17.3.2 b/c/d)
        if(sg.pc==='PC4'||sg.pc==='PC5')
          motivos.push({al:'a',txt:sg.seg+' em '+sg.pc+' (NRO '+sg.nro.toFixed(2)+' — '+sg.metodo+') — situação exige análise aprofundada da atividade real'});
      });
    }
    arr(res,'niosh').forEach(n=>{
      const invi=n.inviavel||n.il===Infinity||/INVI/i.test(n.veredito||'');
      if(invi) motivos.push({al:'a',txt:'NIOSH: tarefa inviável — o redesenho exige análise da atividade'});
      else if(n.il!=null&&n.il>3) motivos.push({al:'a',txt:'NIOSH IL '+n.il.toFixed(2)+' (> 3) — risco alto, analisar a atividade'});
    });
    if(res.corlett&&res.corlett.regioes){
      const acesa=res.corlett.regioes.some(x=>x.pct>=50&&x.rel>0);
      const todosBaixos=mets.length>0&&mets.every(m=>m.ie==null||m.ie<=2);
      if(acesa&&(mets.length===0||todosBaixos))
        motivos.push({al:'a',txt:'Percepção (Corlett: região ≥ 50% com relação ao trabalho) diverge dos métodos — aprofundar antes de concluir e alinhar com o PCMSO'});
    }
    // OS 07/2026 (Erro 4): PI no eixo 4 NÃO é hipótese de AET — é pendência de
    // caracterização psicossocial (COPSOQ II, Eixo 6). A decisão de AET pela via
    // organizacional só se coloca APÓS o rastreio (classe PC real por dimensão).

    // ===== alínea "b" — inadequações/insuficiência das ações adotadas =====
    if(INV&&INV.segmentos){
      INV.segmentos.forEach(sg=>{
        const med=(sg.cp&&sg.cp.medidas||'').trim();
        const semMed=!med||/^inexistente$/i.test(med);
        const pcNum=parseInt((sg.pc||'').replace('PC',''))||0;
        if(pcNum>=3&&semMed)
          motivos.push({al:'b',txt:sg.seg+' com risco caracterizado '+sg.pc+' e medidas preventivas INEXISTENTES — insuficiência das ações adotadas'});
        else if(pcNum>=4&&!semMed)
          motivos.push({al:'b',txt:sg.seg+' permanece em '+sg.pc+' APESAR das medidas descritas ("'+med.slice(0,60)+'") — medidas existentes insuficientes'});
      });
    }

    // ===== alíneas "c" e "d" — fatos declarados pelo RT no inventário =====
    if(inv.aetPcmso) motivos.push({al:'c',txt:'AET sugerida pelo acompanhamento de saúde (PCMSO)'+(inv.aetPcmsoObs?' — '+inv.aetPcmsoObs:'')});
    if(inv.aetAcid)  motivos.push({al:'d',txt:'Análise de acidente/doença relacionada ao trabalho indicou causa nas condições de trabalho'+(inv.aetAcidObs?' — '+inv.aetAcidObs:'')});

    // ===== decisão =====
    const alineas=[...new Set(motivos.map(m=>m.al))].sort();
    const temCD=alineas.includes('c')||alineas.includes('d');
    const temAB=alineas.includes('a')||alineas.includes('b');
    const soAvaliar=motivos.length&&motivos.every(m=>/diverge/.test(m.txt)); // sinais fracos → avaliar
    let indicada=false;
    if(dispensadoAB){ indicada = temCD ? true : (temAB ? 'recomendada' : false); }
    else { indicada = (temCD||temAB) ? (soAvaliar?'avaliar':true) : false; }

    // ===== parecer redigido (padrão editável no inventário) =====
    const cite=alineas.length?('alínea'+(alineas.length>1?'s':'')+' "'+alineas.join('", "')+'"'):'';
    let parecer='';
    if(indicada===true){
      parecer='AET INDICADA — NR-17, item 17.3.2, '+cite+'. Motivos: '
        +motivos.map((m,i)=>(i+1)+') ['+m.al+'] '+m.txt).join('; ')+'. '
        +'A AET deve seguir as etapas do item 17.3.3 ("a" a "f"), com participação dos trabalhadores (17.3.8); '
        +'suas recomendações integram o plano de ação do PGR (17.3.6 "b") e a revisão do inventário de riscos (17.3.5 "b"); '
        +'o relatório fica à disposição por 20 anos (17.3.7).'
        +(dispensadoAB?' Obrigatoriedade decorrente das alíneas "c"/"d" — aplicável mesmo a ME/EPP grau 1-2 e MEI (17.3.4.1).':'');
    } else if(indicada==='recomendada'){
      parecer='AET RECOMENDADA TECNICAMENTE (não obrigatória) — a organização é ME/EPP grau de risco 1-2 ou MEI, dispensada da AET pelas alíneas "a"/"b" (NR-17, 17.3.4), permanecendo obrigada aos demais requisitos da NR-17. Sinais que fundamentam a recomendação: '
        +motivos.map((m,i)=>(i+1)+') ['+m.al+'] '+m.txt).join('; ')+'. '
        +'Caso o PCMSO sugira ou análise de acidente/doença aponte causa nas condições de trabalho (alíneas "c"/"d"), a AET torna-se obrigatória (17.3.4.1).';
    } else if(indicada==='avaliar'){
      parecer='AVALIAR NECESSIDADE DE AET — NR-17, item 17.3.2, '+cite+'. Sinais não conclusivos: '
        +motivos.map((m,i)=>(i+1)+') ['+m.al+'] '+m.txt).join('; ')+'. '
        +'Recomenda-se reobservação dirigida e alinhamento com o PCMSO antes da decisão definitiva; registrar a conclusão nesta AEP (17.3.1.2.1).';
    } else {
      parecer='AET NÃO INDICADA pelos dados desta AEP — nenhuma das hipóteses do item 17.3.2 da NR-17 ("a" a "d") foi observada: classes atuais abaixo de PC4, ações adotadas compatíveis com os riscos caracterizados, sem sugestão do PCMSO e sem acidente/doença com causa nas condições de trabalho. Decisão registrada nesta AEP (17.3.1.2.1); manter acompanhamento no ciclo do GRO (melhoria contínua, Manual NR-01).';
    }
    return {indicada, motivos, alineas, porte, dispensadoAB, parecer};
  }

  /* ---------- PLANO DE AÇÃO — motor de recomendação (fonte única) ----------
     NR-17, 17.3.6 "a" + NR-01, 1.5.5.2: plano de ação com medidas, cronograma,
     responsáveis e formas de acompanhamento/aferição de resultados.
     Motor DETERMINÍSTICO (não aleatório): lê os segmentos caracterizados do
     inventário (método + classe PC) e os PIs da varredura, e sugere a ação
     ancorada no item da NR-17 que trata daquele problema. Hierarquia conforme
     NR-01, 1.5.5.1.2 (eliminação > engenharia > administrativa > EPI).
     Prazos são SUGESTÃO por classe — o RT ajusta ao cronograma do PGR. */
  const PLANO_ACOES={
    niosh:{h:'Engenharia › Administrativa',t:'Implantar meios técnicos facilitadores (talha, mesa elevatória, transportador) — 17.5.4 "a"; adequar peso e formato da carga — 17.5.4 "b"; organizar alturas e locais de pega/depósito para eliminar flexões, extensões e rotações — 17.5.2 "a"; limitar duração e frequência dos levantamentos — 17.5.4 "c"; alternância/pausas em períodos não superiores a 2 h — 17.5.4 "e"; orientação sobre levantamento — 17.5.5. Eficácia: remedição NIOSH (meta IL ≤ 1).'},
    kimlhc:{h:'Engenharia › Administrativa',t:'Reduzir massa efetiva / usar auxílio mecânico — 17.5.4 "a"/"b"; melhorar condições de execução e postura de pega — 17.5.2; reduzir frequência e duração — 17.5.4 "c"; alternância/pausas ≤ 2 h — 17.5.4 "e". Eficácia: remedição KIM-LHC (meta < 20 pts).'},
    lifft:{h:'Engenharia › Administrativa',t:'Reduzir carga cumulativa lombar: auxílio mecânico e adequação de pesos — 17.5.4 "a"/"b"; reduzir nº de levantamentos/dia — 17.5.4 "c"; alturas de pega/depósito — 17.5.2 "a"; alternância/pausas ≤ 2 h — 17.5.4 "e". Eficácia: remedição LiFFT.'},
    kimpp:{h:'Engenharia › Administrativa',t:'Adequar o dispositivo de transporte (rodízios, manutenção, tipo) e o estado do piso; adequar massa movida, pega e frequência — 17.5.3; reduzir distâncias percorridas — 17.5.4 "d"; alternância/pausas — 17.5.4 "e". Eficácia: remedição KIM-PP.'},
    reba:{h:'Engenharia › Administrativa',t:'Redesenho do posto para eliminar posturas extremas de tronco/pescoço: alturas do plano de trabalho e alcances — 17.6.3 "a"/"b"/"c"; espaços de trabalho suficientes — 17.4.6; medidas técnicas/organizacionais contra sobrecarga estática e dinâmica — 17.4.2; se rodízio for adotado, formalizar escala e registro (17.4.3.1 "b"). Eficácia: remedição REBA.'},
    owas:{h:'Engenharia › Administrativa',t:'Reduzir a frequência das categorias de postura penosas: redesenho do posto e alturas — 17.6.3, 17.4.6; mecanização das fases críticas — 17.4.2; alternância de atividades — 17.4.3.1 "b". Eficácia: nova amostragem OWAS representativa.'},
    rula:{h:'Engenharia › Administrativa',t:'Adequar o plano de trabalho e a zona de alcance dos MMSS — 17.6.3 "b"/"c"; eliminar elevação/abdução de ombro acima do nível seguro; dispositivo de sustentação para ferramentas — 17.7.4; alternância/pausas — 17.4.3.1 "a"/"b". Eficácia: remedição RULA.'},
    shoulder:{h:'Engenharia › Administrativa',t:'Rebaixar o ponto de operação para abaixo do nível do ombro — 17.6.3; sustentação de ferramenta/peça — 17.7.4; reduzir frequência de alcances altos e alternar tarefas — 17.4.3.1 "b". Eficácia: remedição Shoulder Tool.'},
    ocra:{h:'Administrativa › Engenharia',t:'Implantar 2 ou mais alternativas do 17.4.3.1: pausas computadas como trabalho efetivo e fora do posto ("a", 17.4.3.2); alternância de grupos musculares ("b"); alteração do modo de execução/organização da tarefa ("c"); ferramentas com empunhadura adequada à tarefa e ao uso de luvas — 17.7.5/17.7.6. Eficácia: remedição OCRA (fator de recuperação e MD).'},
    strain:{h:'Administrativa › Engenharia',t:'Reduzir intensidade e duração do esforço de punho/mão: adequação de ferramenta e pega — 17.7.5/17.7.6; pausas e alternância — 17.4.3.1 "a"/"b"; limitar horas/dia na tarefa crítica. Eficácia: remedição Strain Index.'},
    duet:{h:'Administrativa › Engenharia',t:'Reduzir a dose cumulativa distal: alternância de tarefas e pausas — 17.4.3.1 "a"/"b"; adequação de ferramentas — 17.7.5/17.7.6; revisar método de trabalho — 17.4.3.1 "c". Eficácia: remedição DUET.'},
    rosa:{h:'Engenharia › Administrativa',t:'Mobiliário com regulagens adaptáveis — 17.6.1; assento conforme requisitos mínimos — 17.6.6; apoio para os pés — 17.6.4; monitor com mobilidade/ajuste e adaptação de teclado/mouse (inclusive portátil) — 17.7.3/17.7.3.1/17.7.3.2; alternância de posturas — 17.6.2. Eficácia: remedição ROSA.'},
    nasatlx:{h:'Organizacional',t:'Revisar a organização do trabalho — 17.4.1 (normas de produção, exigência de tempo, ritmo, conteúdo das tarefas e aspectos cognitivos "f"); pausas para recuperação psicofisiológica — 17.4.3.1 "a"; avaliação de desempenho considerando repercussões sobre a saúde — 17.4.4. Acompanhar pelo módulo psicossocial (COPSOQ).'},
    conforto:{h:'Engenharia',t:'Medidas de controle de ruído de fundo para conforto acústico — 17.8.4.1 (referência 17.8.4.1.1/17.8.4.1.2); controle de temperatura, velocidade do ar e umidade — 17.8.4.2; evitar correntes de ar diretas — 17.8.4.2.1. Eficácia: nova medição.'},
    ieq:{h:'Organizacional',t:'Revisar a organização do trabalho no fator constatado — 17.4.1 (normas de produção, exigência de tempo, ritmo, conteúdo das tarefas, aspectos cognitivos "f"); pausas e alternância — 17.4.3.1; avaliação de desempenho considerando repercussões sobre a saúde — 17.4.4. Eficácia: nova constatação em campo com repontuação do IEq (meta: reduzir o IE).'},
    iluminancia:{h:'Engenharia',t:'Adequar os níveis de iluminamento aos mínimos da NHO 11 — 17.8.3; projeto que evite ofuscamento, reflexos, sombras e contrastes excessivos — 17.8.2. Eficácia: nova medição NHO 11.'}
  };
  const PLANO_PRAZO={PC5:'Imediato: mitigar/bloquear a exposição; plano ≤ 30 dias',PC4:'≤ 90 dias',PC3:'≤ 180 dias',PC2:'≤ 12 meses',PC1:'Manter e monitorar (ciclo do GRO)'};
  function planoAcaoSugestao(ghe){
    const itens=[]; let INV=null;
    try{ INV=montarInventario(ghe.id); }catch(e){}
    if(INV&&INV.segmentos) INV.segmentos.forEach(sg=>{
      const pcN=parseInt((sg.pc||'').replace('PC',''))||0;
      if(pcN<3) return; // Seção 5 da metodologia: medida corretiva só PC3+; PC1/PC2 = monitoramento
      const a=(sg.tipo==='nc')
        ? {h:'Conforme o requisito',t:'Adequar o requisito descumprido — '+sg.metodo.replace(/^(NC normativa |NC comprovada por medição |Gradação descritiva 5\.8 |Regime ambiental · )/,'')+'. Medida mitigadora não altera o piso PC3 enquanto o requisito permanecer descumprido (MM-001, cap. 9 "b"); reclassificação só na reavaliação do risco residual, após a correção (NR-01, 1.5.4.4.6 "a").'}
        : (PLANO_ACOES[sg.id]||{h:'Conforme avaliação',t:'Definir medidas de prevenção conforme NR-17 e reavaliar.'});
      itens.push({k:'seg:'+sg.id, risco:sg.seg+' — '+sg.metodo+' · '+sg.pc+' (NRO '+sg.nro.toFixed(2).replace('.',',')+')'+(sg.tarefa&&sg.tarefa!=='—'?' · '+sg.tarefa:''),
        acao:a.t, hier:a.h, prazo:PLANO_PRAZO[sg.pc]||'', resp:'',
        acomp:'Remedição pelo mesmo método após implantação (NR-01, 1.5.4.4.6 "a") + verificação in loco; meta: reduzir a classe', status:'Prevista', origem:'auto'});
    });
    const vr=ghe.varreduraResumo;
    // Roteamento do PI pelo classificador de regime (4.8):
    // · desempenho → providência de CARACTERIZAÇÃO (medir/avaliar; medida só após laudo)
    // · psicossocial → fora do plano (pendência COPSOQ, conduzida pelo Eixo 6)
    // · fora_escopo → fora do plano (remessa PGR/NR-08 registrada no inventário)
    // · normativo/dupla → a NC já gera ação própria via segmento (não duplicar)
    const _regPI=(pi)=>{
      if(pi.k){ const p=pi.k.split('_'); return regimeItem(p[0],+p[1]); }         // resumo novo (grava a chave)
      const m=(pi.txt||'').match(/^(\d+)\.(\d+)/);                                 // legado: nº no texto (eixo 1)
      if(m) return regimeItem(pi.eixo,(+m[2])-1);
      return regimeItem(pi.eixo,0);                                                // legado sem chave: regime do eixo
    };
    if(vr&&vr.piList) vr.piList.forEach((pi,i)=>{
      if(_regPI(pi)!=='desempenho') return;
      itens.push({k:'pi:'+pi.eixo+':'+i, risco:'PI (varredura) · Eixo '+pi.eixo+': '+pi.txt,
        acao:'Caracterizar por medição/método indicado no gatilho'+(pi.ref?' — '+pi.ref:'')+(pi.obs?'. Observação de campo: '+pi.obs:'')+'. Definição de medidas somente após o laudo (não se classifica o que não foi medido).',
        hier:'Caracterização (medição/método)', prazo:'≤ 30 dias (medição)', resp:'',
        acomp:'Laudo emitido e resultado lançado neste GHE', status:'Prevista', origem:'auto'});
    });
    return itens;
  }

  /* ---------- marca do profissional ---------- */
  function brand(){ try{return JSON.parse(localStorage.getItem(K_BRAND)||'{}')}catch(e){return{}} }
  function salvarBrand(b){ try{localStorage.setItem(K_BRAND,JSON.stringify(b));return true;}catch(e){alert('Não foi possível salvar a marca (armazenamento cheio).');return false;} }

  /* ---------- exportar / importar (backup do trabalho) ---------- */
  const K_LASTEXP='ec_ultima_exportacao';
  function diasSemBackup(){
    try{
      const p=proj(); const temTrabalho=(p.setores||[]).some(s=>(s.ghes||[]).length);
      if(!temTrabalho) return 0;
      const ult=localStorage.getItem(K_LASTEXP);
      if(!ult) return 999;
      return Math.floor((Date.now()-new Date(ult).getTime())/86400000);
    }catch(e){ return 0; }
  }
  /* ---------- COMPOSITOR DE DESCRIÇÕES (padrão VOASEG) ----------
     Molde fixo + campos atômicos do RT = texto organizado SEMPRE.
     Quatro perfis de atividade (a retórica muda de esqueleto, não de ordem):
     operacional · administrativa · repetitiva · condução. Sem IA: determinístico. */
  const SIGLAS=['NR','EPI','EPC','EPIs','EPCs','IBUTG','AET','AEP','GHE','GES','NHO','ISO','CA','PC','COPSOQ','TI','RH','LED','CLT','CPU','MMSS','MMII','PGR','UR','VMB','VCI','LER','DORT'];
  function _minusc(s){
    s=String(s||'').trim().replace(/\s+/g,' ');
    if(!s) return s;
    return s.split(' ').map((w,i)=>{
      if(SIGLAS.includes(w)||/\d/.test(w)) return w;                 // sigla ou tem número: preserva
      if(w===w.toUpperCase()&&w.length>1) w=w.toLowerCase();          // GRITADO → minúsculo
      if(i===0) w=w[0].toLowerCase()+w.slice(1);                      // 1ª palavra minúscula (meio de frase)
      return w;
    }).join(' ');
  }
  function _cap(fr){ fr=fr.trim(); return fr? fr[0].toUpperCase()+fr.slice(1):fr; }
  function _lista(a){ a=(a||[]).map(_minusc).filter(Boolean); if(a.length<2) return a[0]||''; return a.slice(0,-1).join(', ')+' e '+a[a.length-1]; }
  function _fim(fr){ fr=fr.trim(); return /[.!?]$/.test(fr)?fr:fr+'.'; }
  function _de(s){ // 'de ' + texto, contraindo o artigo inicial (de o→do, de a→da…)
    s=String(s||'').trim();
    const m=s.match(/^(o|a|os|as)\s+(.*)$/i);
    if(m){ const art=m[1].toLowerCase(); const map={o:'do',a:'da',os:'dos',as:'das'}; return map[art]+' '+m[2]; }
    return 'de '+s;
  }

  function comporAtividade(c){
    /* ---- MOLDE AEP Rev01 (blocos A1 a A6) ----
       A1 enunciado tipológico: natureza + meios + postura predominante +
          alternância e seu gatilho
       A2 núcleo de tarefas equivalentes: enumeração → declaração de
          equivalência → DENOMINADOR BIOMECÂNICO comum → variável que muda
       A3 tarefas de demanda distinta (denominador próprio) + transporte manual
       A4 efeito da alternância sobre o padrão postural
       A5 tarefas acessórias (conservação, abastecimento, deslocamentos)
       A6 regime/sazonalidade: entressafra e safra em texto único, com o que
          ACRESCE e o que ELEVA
       Campos antigos continuam aceitos (retrocompatível).                  */
    c=c||{}; const P=[]; const perfil=c.perfilDesc||'operacional';
    const n=c.nucleo||{}, alt=c.alternancia||{}, saz=c.sazonal||{};
    const pb=(c.postura&&c.postura.base)?_minusc(c.postura.base):'';

    /* ---------- A1 · enunciado tipológico ---------- */
    let a1='';
    if(perfil==='administrativa'){
      a1='Atividade administrativa informatizada'
        +(n.equipamentos?', executada em terminal de trabalho ('+_minusc(n.equipamentos)+')':'')
        +(pb?', em '+pb+' mantida como padrão predominante':', em postura sentada mantida como padrão predominante');
    } else if(perfil==='repetitiva'){
      a1='Atividade '+(c.funcaoGlobal?_minusc(c.funcaoGlobal):'industrial de ciclo curto')
        +(pb?', desenvolvida em '+pb:'');
    } else if(perfil==='conducao'){
      a1='Atividade de condução'+(n.veiculo?' de '+_minusc(n.veiculo):'')
        +(pb?', em '+pb:', em postura sentada mantida');
    } else if(perfil==='monitoramento'){
      a1='Atividade de monitoramento'+(n.objeto?' de '+_minusc(n.objeto):' de processo')
        +(pb?', em '+pb:'');
    } else {
      a1='Atividade '+(c.funcaoGlobal?_minusc(c.funcaoGlobal):'operacional')
        +(pb?', desenvolvida em '+pb+' como padrão predominante':'');
    }
    if(alt.para){
      a1+=', com alternância '+(alt.regime?_minusc(alt.regime):'intermitente')
        +' para '+_minusc(alt.para)
        +(alt.gatilho?' '+_minusc(alt.gatilho):'')
        +(alt.demanda!==false?', sob demanda':'');
    }
    P.push(a1);

    /* ---------- A2 · núcleo de tarefas equivalentes ---------- */
    const tarefas=(c.tarefas||[]).map(x=>String(x).trim()).filter(Boolean);
    if(tarefas.length){
      let a2='As tarefas'
        +(perfil==='administrativa'?' informatizadas':'')
        +' ('+_lista(tarefas)+')';
      if(c.denominador){
        a2+=' compartilham '+(perfil==='administrativa'?'demanda postural equivalente':'o mesmo denominador biomecânico')
          +': '+_minusc(c.denominador);
        if(c.variavel) a2+=', variando apenas '+_minusc(c.variavel);
      } else if(perfil==='administrativa'){
        a2+=' compartilham demanda postural equivalente: postura sentada com acionamento de dispositivos de entrada e leitura em monitor'
          +(c.variavel?', variando apenas '+_minusc(c.variavel):', variando apenas o conteúdo processado');
      }
      P.push(a2);
    }

    /* ---------- A3 · tarefas de demanda distinta ---------- */
    if(c.distintas&&String(c.distintas).trim())
      P.push('Distinguem-se '+_minusc(String(c.distintas)));
    // núcleo crítico do perfil operacional/repetitivo entra como demanda própria
    if(perfil==='operacional' && n.nome){
      let f=_cap(_minusc(n.nome))+' é realizada'+(n.instrumento?' com '+_minusc(n.instrumento):'')
        +(n.carga?' ('+String(n.carga).trim()+')':'')
        +(n.pega?', com pega '+_minusc(n.pega):'')
        +(n.despejo?' e despejo '+_minusc(n.despejo):'')
        +(n.ritmo?', em ritmo '+_minusc(n.ritmo):'')
        +(n.ciclos?' de '+_minusc(n.ciclos):'');
      P.push(f);
    }
    if(perfil==='repetitiva' && n.nome){
      P.push(_cap(_minusc(n.nome))+' é executada em ciclos de aproximadamente '+_minusc(n.ciclo||'')
        +(n.acoes?', com '+_minusc(n.acoes)+' ações técnicas por ciclo':'')
        +(n.instrumento?', com uso de '+_minusc(n.instrumento):'')
        +(n.ritmoImposto?', em ritmo imposto por '+_minusc(n.ritmoImposto):''));
    }
    if(perfil==='monitoramento'){
      if(n.meios||n.regime) P.push('O monitoramento é realizado'+(n.meios?' por meio de '+_minusc(n.meios):'')+(n.regime?', em regime '+_minusc(n.regime):''));
      if(n.intervencoes) P.push(_cap('as intervenções compreendem '+_minusc(n.intervencoes)));
      if(n.atencao) P.push(_cap('a atividade exige '+_minusc(n.atencao)));
    }
    if(perfil==='conducao'){
      if(n.horas||n.vias) P.push('A condução'+(n.horas?' ocupa aproximadamente '+_minusc(n.horas)+' da jornada':'')+(n.vias?', em '+_minusc(n.vias):''));
      P.push('A exposição a vibração de corpo inteiro decorrente da condução é gradada no PGR (remessa registrada)');
    }
    if(c.transporte&&c.transporte.objeto)
      P.push((/configura|manual/i.test(c.transporte.objeto)?'':'O posicionamento manual de ')+_minusc(c.transporte.objeto)
        +' configura movimentação manual de cargas'
        +(c.transporte.pega?', com levantamento a partir de '+_minusc(c.transporte.pega):'')
        +(c.transporte.dist?' e transporte em percurso de '+_minusc(c.transporte.dist):''));

    if(perfil==='administrativa'&&(n.horasTela||n.exigencias)){
      if(n.horasTela) P.push('O uso do terminal ocupa aproximadamente '+_minusc(n.horasTela)+' da jornada');
      if(n.exigencias) P.push(_cap('as exigências predominantes são '+_minusc(n.exigencias)));
    }

    /* ---------- A4 · efeito da alternância ---------- */
    if(alt.efeito) P.push(_cap('a alternância '+_minusc(alt.efeito)));

    /* ---------- posturas marcantes (complemento do denominador) ---------- */
    if(c.postura&&c.postura.marcantes&&c.postura.marcantes.length)
      P.push('A execução impõe '+_lista(c.postura.marcantes));

    /* ---------- A5 · tarefas acessórias ---------- */
    if(c.acessorias&&String(c.acessorias).trim())
      P.push('Integram ainda a atividade '+_minusc(String(c.acessorias)));

    /* ---------- A6 · regime / sazonalidade ---------- */
    if(saz.entressafra||saz.safraAcresce||saz.safraEleva){
      let a6='Variação sazonal: na entressafra, '
        +(saz.entressafra?_minusc(saz.entressafra):'a atividade restringe-se ao núcleo descrito')
        +'; na safra, '
        +(saz.safraAcresce?'acrescem-se '+_minusc(saz.safraAcresce):'mantém-se o mesmo conteúdo')
        +(saz.safraEleva?', com elevação '+_de(_minusc(saz.safraEleva)):'')+'';
      P.push(a6);
    }
    return P.map(x=>_fim(_cap(x))).join(' ');
  }
  function _feminino(s){ // heurística de gênero pela 1ª palavra (sala, área, portaria → fem; setor, galpão → masc)
    const w=String(s||'').trim().split(/\s+/)[0]||'';
    return /[aã]$/i.test(w.normalize('NFC'));
  }
  function comporSetor(c){
    /* ---- MOLDE AEP Rev01 · v70 (padrão "Sala de balança") ----
       F1 denominação + destinação + fluxos registrados + atendimento (a quem
          e onde)
       F2 ambiente (tipo/climatização) + contiguidade + pé-direito + postos +
          mobiliário com cotas + distância entre postos
       F3 atendimento em detalhe: postura + plano + dispositivo (vão/
          passa-documentos) + orientação
       F3b ortostático · armazenamento · elementos indutores (quando houver)
       F4 demais equipamentos do ambiente
       F5 piso + circulação
       F6 iluminação artificial + aporte natural + incidência solar
       Campos antigos (destinacao sem denominacao, ambiente, piso, circulacao,
       elementos, iluminacao) continuam aceitos: bloco vazio não gera frase.
       Remessa calor/ruído ao PGR: emitida salvo remessaPGR===false.        */
    c=c||{}; const P=[];
    /* ---------- F1 · denominação, destinação, fluxos, atendimento ---------- */
    if(c.denominacao){
      let f1=_minusc(c.denominacao);
      if(c.destinacao) f1+=', '+(_feminino(c.denominacao)?'destinada ':'destinado ')+_minusc(c.destinacao);
      if(c.fluxos) f1+=' e ao registro dos fluxos de entrada e saída de '+_minusc(c.fluxos);
      if(c.atdPublico) f1+=', com atendimento a '+_minusc(c.atdPublico)
        +' realizado'+(c.atdLocal?' '+_minusc(c.atdLocal):' no próprio posto de trabalho');
      P.push(f1);
    } else if(c.destinacao) P.push('Setor '+_minusc(c.destinacao));
    /* ---------- F2 · ambiente + postos + cotas ---------- */
    let f2='';
    if(c.ambiente) f2=_minusc(c.ambiente)
      +(c.contiguidade?', '+_minusc(c.contiguidade):'')
      +(c.pedireito?', com pé-direito de '+String(c.pedireito).trim():'');
    if(c.postos){
      const pt=_minusc(c.postos)
        +(c.mobiliario?', cada um constituído por '+_minusc(c.mobiliario):'')
        +(c.distPostos?', distanciados entre si em '+String(c.distPostos).trim():'');
      f2=f2?(f2+' e '+pt):_cap(pt);
    }
    if(f2) P.push(f2);
    /* ---------- F3 · atendimento em detalhe ---------- */
    if(c.atdPostura||c.atdDispositivo){
      const pub=_minusc(c.atdPublico||'');
      let f3='O atendimento'+(pub?(/s$/.test(pub)?' aos ':' ao ')+pub:'')+' é realizado'
        +(c.atdPostura?' em postura '+_minusc(c.atdPostura):'')
        +(c.atdPlano?', '+_minusc(c.atdPlano):'');
      if(c.atdDispositivo){
        const disp=_minusc(c.atdDispositivo);
        f3+=', com '+disp+(/s$/.test(disp)?' voltados':' voltado')
          +(c.atdOrientacao?' '+_minusc(c.atdOrientacao):' à área de circulação');
      }
      P.push(f3);
    }
    if(c.ortostatico) P.push(_cap(_minusc(c.ortostatico)));
    if(c.armazenamento) P.push('Armazenamento de '+_minusc(c.armazenamento));
    if(c.elementos) P.push(_cap('elementos que induzem postura ou deslocamento: '+_minusc(c.elementos)));
    /* ---------- F4 · equipamentos ---------- */
    if(c.equipamentos) P.push('Compõem ainda o ambiente '+_minusc(c.equipamentos));
    /* ---------- F5 · piso e circulação ---------- */
    if(c.piso) P.push('Piso '+_minusc(c.piso)
      +(c.circulacao?', com circulação '+_minusc(c.circulacao):''));
    else if(c.circulacao) P.push('Circulação '+_minusc(c.circulacao));
    /* ---------- F6 · iluminação + aporte natural + insolação ---------- */
    if(c.iluminacao){
      const il=_minusc(c.iluminacao);
      P.push('Sistema de iluminação '+(/^(artificial|mista|natural)/.test(il)?'':'artificial ')+il
        +(c.aporteNatural?', com aporte de luz natural '+_minusc(c.aporteNatural):'')
        +(c.insolacao?', com incidência solar direta '+_minusc(c.insolacao):''));
    }
    if(c.ruido) P.push(_cap(_minusc(c.ruido)));
    if(c.remessaPGR!==false)
      P.push('Calor e ruído como risco à saúde: gradados no PGR/NR-09 (remessa registrada); conforto térmico e acústico verificados nos itens do Eixo 3');
    if(c.ocupacao) P.push('Ocupação '+_minusc(c.ocupacao)+' ao longo da jornada');
    if(c.obs) P.push(_cap(_minusc(c.obs)));
    return P.map(x=>_fim(_cap(x))).join(' ');
  }
  const K_BIB='ec_bib_tarefas';
  // Sementes GENÉRICAS e EDITÁVEIS — chave livre (função OU setor, como o RT
  // preferir). Guardar com o mesmo nome SUBSTITUI; o vocabulário final é do RT.
  const BIB_PADRAO={
    'Caldeira':['alimentação manual da fornalha com pá','limpeza do cinzeiro','ronda de leitura de manômetros','abertura e fechamento de válvulas'],
    'Moenda':['recepção de sacos paletizados','içamento e despejo na moega','controle do fluxo da esteira','limpeza da área de moagem'],
    'Supervisório / sala de controle':['monitoramento de telas do supervisório','registro de parâmetros do processo','acionamentos e manobras pelo sistema','comunicação por rádio com o campo'],
    'Almoxarifado':['recebimento e conferência de materiais','armazenagem em prateleiras e porta-paletes','separação de itens para requisições','lançamentos no sistema de estoque'],
    'Administrativo':['elaboração e conferência de documentos','lançamentos em sistema informatizado','atendimento telefônico e por e-mail','arquivamento físico e digital'],
    'Recepção / portaria':['atendimento e identificação de visitantes','controle de acesso e registros de entrada','recebimento de correspondências','comunicação com os setores internos'],
    'Segurança patrimonial':['vigilância de áreas por rondas programadas','monitoramento de CFTV','controle de acesso de veículos e pessoas','registro de ocorrências'],
    'Eletricista de manutenção':['inspeção de painéis e comandos elétricos','substituição de componentes e luminárias','manobras e bloqueio/etiquetagem (LOTO)','lançamento de ordens de serviço'],
    'Mecânico de manutenção':['inspeção e lubrificação de equipamentos','desmontagem e montagem de conjuntos','uso de ferramentas manuais e torque','apoio a paradas de manutenção'],
    'Casa de força':['ronda de leitura de painéis e geradores','manobras de chaves e disjuntores','registro de parâmetros elétricos','comunicação com a operação'],
    'Limpeza / serviços gerais':['varrição e lavagem de pisos','coleta e transporte de resíduos','limpeza de sanitários e vestiários','reposição de insumos de higiene'],
    'Cozinha / refeitório':['pré-preparo e cocção de alimentos','manipulação de panelas e utensílios','porcionamento e distribuição','higienização de utensílios e bancadas'],
    'Motorista':['inspeção veicular de rotina','condução em vias internas e externas','acompanhamento de carga e descarga','preenchimento de registros de viagem']
  };
  function bibTarefas(){ try{ const b=JSON.parse(localStorage.getItem(K_BIB)||'null'); return b&&typeof b==='object'?b:JSON.parse(JSON.stringify(BIB_PADRAO)); }catch(e){ return JSON.parse(JSON.stringify(BIB_PADRAO)); } }
  // ===== BIBLIOTECA QUE APRENDE (v60) =====
  // O caminho principal é o TEXTO LIVRE do RT. Cada composição ensina o app:
  // as tarefas digitadas entram num repositório plano e voltam por BUSCA —
  // sem menus, sem categorias obrigatórias, sem teto de funções.
  const K_APR='ec_tarefas_aprendidas';
  function _aprendidas(){ try{ const a=JSON.parse(localStorage.getItem(K_APR)||'[]'); return Array.isArray(a)?a:[]; }catch(e){ return []; } }
  function aprenderTarefas(lista){
    if(!lista||!lista.length) return;
    let a=_aprendidas();
    lista.map(x=>String(x||'').trim()).filter(x=>x.length>=4).forEach(x=>{
      const i=a.findIndex(y=>y.toLowerCase()===x.toLowerCase());
      if(i>=0) a.splice(i,1);
      a.unshift(x);                       // mais recente primeiro
    });
    a=a.slice(0,500);
    try{ localStorage.setItem(K_APR,JSON.stringify(a)); }catch(e){}
  }
  function buscarTarefas(q,limite){
    q=String(q||'').trim().toLowerCase(); limite=limite||8;
    const vistos=new Set(), out=[];
    const add=x=>{ const k=x.toLowerCase(); if(!vistos.has(k)){ vistos.add(k); out.push(x); } };
    _aprendidas().forEach(add);                              // o que o RT já usou vem primeiro
    const b=bibTarefas(); Object.keys(b).forEach(s=>b[s].forEach(add));  // sementes por último
    if(!q) return out.slice(0,limite);
    return out.filter(x=>x.toLowerCase().includes(q)).slice(0,limite);
  }
  function bibSalvar(nome,tarefas){
    if(!nome||!tarefas||!tarefas.length) return false;
    const b=bibTarefas(); b[nome]=tarefas.slice(0,20);
    try{ localStorage.setItem(K_BIB,JSON.stringify(b)); return true; }catch(e){ return false; }
  }

  /* ---------- PONTE PARA O PGR (robô Python da VOASEG) ----------
     Exporta o inventário JÁ CALCULADO pelo motor (montarInventario) de todos
     os GHEs — o robô do PGR consome estes números prontos e NUNCA recalcula:
     régua e severidades têm fonte única (este core). */
  function montarPontePGR(){
    const pj=proj(); const ghes=[];
    (pj.setores||[]).forEach(st=>(st.ghes||[]).forEach(g=>{
      const R=montarInventario(g.id); if(!R) return;
      const seg=s=>({segmento:s.seg||'', tarefa:s.tarefa||'', metodo:s.metodo||'', tipo:s.tipo||'metodo',
        escore:(s.escore!=null?s.escore:''), ie:s.ie, fec:s.fec, p:s.p, s:s.s, nro:s.nro, pc:s.pc,
        danos:(s.cp&&(s.cp.danos||s.cp.danosPad))||'', medidas:(s.cp&&s.cp.medidas)||'Inexistente',
        fonte:(s.cp&&s.cp.fonte)||'', prevalece:!!s.prevalece});
      ghes.push({ ghe:g.nome||'', setor:st.nome||'', efetivo:R.efetivo, h:R.totalH, m:R.totalM,
        dataAval:(R.inv&&R.inv.dataAval)||'', piorNRO:R.piorNRO||null, piorPC:R.piorPC||'',
        aet:(R.piorPC==='PC4'||R.piorPC==='PC5')?'Sim':'Não',
        segmentos:R.segmentos.map(seg), complementares:(R.complementares||[]).map(seg) });
    }));
    return { ergocampo_pgr:1, geradoEm:new Date().toISOString(),
      regua:{PC1:'≤4,00',PC2:'≤5,99',PC3:'≤12,00',PC4:'≤19,99',PC5:'≥20,00'},
      metodologia:'MM-001 Rev01 VOASEG — NRO=P×S · instrumental: P=IE×FeC (Quadros 8 e 3) · ambiental: P pelo Quadro 10 (IE/FeC N/A) · descumprimento normativo: gradação descritiva 5.8 + piso PC3 (cap. 9)',
      ghes };
  }
  function exportarPGR(){
    const ponte=montarPontePGR();
    if(!ponte.ghes.length){ alert('Nenhum GHE no projeto para exportar.'); return; }
    const blob=new Blob([JSON.stringify(ponte,null,1)],{type:'application/json'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='ErgoCampo_ponte_PGR_'+hoje().replace(/\//g,'-')+'.json';
    a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  }
  function exportar(){
    try{ localStorage.setItem(K_LASTEXP,new Date().toISOString()); }catch(e){}
    const pacote={ergocampo:1,exportadoEm:new Date().toISOString(),projeto:proj(),brand:brand()};
    const blob=new Blob([JSON.stringify(pacote,null,1)],{type:'application/json'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='ErgoCampo_projeto_'+hoje().replace(/\//g,'-')+'.json';
    a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  }
  const K_SNAP='ec_snapshot_pre_import';
  function validaProjeto(p){
    if(!p||typeof p!=='object') return 'estrutura ausente';
    if(!Array.isArray(p.setores)) return 'setores não é lista';
    for(const s of p.setores){
      if(!s||typeof s!=='object'||!s.id) return 'setor sem id';
      if(!Array.isArray(s.ghes)) return 'GHEs de um setor não é lista';
      for(const g of s.ghes){
        if(!g||typeof g!=='object'||!g.id) return 'GHE sem id';
        if(g.resp!=null&&typeof g.resp!=='object') return 'respostas corrompidas';
        if(g.resultados!=null&&typeof g.resultados!=='object') return 'resultados corrompidos';
      }
    }
    return null; // válido
  }
  function importar(file,cb){
    const r=new FileReader();
    r.onload=()=>{
      try{
        const p=JSON.parse(r.result);
        if(!p||p.ergocampo!==1||!p.projeto) throw 'formato';
        const erro=validaProjeto(p.projeto);
        if(erro) { alert('Backup rejeitado — estrutura inválida ('+erro+'). Nada foi alterado no projeto atual.'); cb&&cb(false); return; }
        // snapshot do projeto ATUAL antes de sobrescrever — permite desfazer
        try{ localStorage.setItem(K_SNAP,localStorage.getItem(K_PROJ)||''); }catch(_){}
        _proj=p.projeto; _proj.mut=(_proj.mut||0)+1;
        localStorage.setItem(K_PROJ,JSON.stringify(_proj));
        if(p.brand&&Object.keys(p.brand).length) salvarBrand(p.brand);
        cb&&cb(true);
      }catch(e){ alert('Arquivo inválido. Use um backup exportado pelo próprio ErgoCampo. Nada foi alterado no projeto atual.'); cb&&cb(false); }
    };
    r.readAsText(file);
  }
  function temSnapshotImport(){ try{ return !!localStorage.getItem(K_SNAP); }catch(e){ return false; } }
  function desfazerImport(){
    try{
      const s=localStorage.getItem(K_SNAP); if(!s){ alert('Não há importação para desfazer.'); return false; }
      localStorage.setItem(K_PROJ,s); localStorage.removeItem(K_SNAP); _proj=JSON.parse(s);
      return true;
    }catch(e){ alert('Não foi possível desfazer.'); return false; }
  }

  /* ---------- apoio às telas de avaliação ---------- */
  // Preenche identificação a partir do projeto/GHE ativo e desenha a faixa de contexto.
  function aplicarContexto(map){
    const c=ctx(); if(!c) return null;
    const p=proj(), b=brand();
    const valores={empresa:p.empresa||'',setor:(c.setor.nome+(c.ghe.setor_func?' · '+c.ghe.setor_func:'')),
                   ghe:c.ghe.nome,data:hoje(),resp:p.resp||b.nome||''};
    Object.keys(map||{}).forEach(campo=>{
      const el=document.getElementById(map[campo]);
      if(el&&!el.value) el.value=valores[campo]||'';
    });
    return c;
  }
  // Ferramenta aberta SEM contexto: oferece vincular a um GHE na hora.
  // Ao escolher, recarrega a mesma página com ?ghe= — entra no fluxo normal.
  function ofertaVinculo(){
    const p=proj();
    const ghes=[];
    p.setores.forEach(s=>(s.ghes||[]).forEach(g=>ghes.push({id:g.id,rot:s.nome+' · '+g.nome})));
    const div=document.createElement('div');
    div.id='ecCtxBar';
    let opts='<option value="">— avaliação avulsa (sem vínculo) —</option>';
    ghes.forEach(g=>opts+='<option value="'+esc(g.id)+'">'+esc(g.rot)+'</option>');
    div.innerHTML=
      '<style>#ecCtxBar{position:sticky;top:0;z-index:60;background:#0d1824;color:#c3d1e2;display:flex;align-items:center;gap:10px;padding:8px 14px;font:600 12.5px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;border-bottom:2px solid #24435c}'+
      '#ecCtxBar select{flex:1;min-width:0;background:#12202e;color:#fff;border:1px solid #24435c;border-radius:8px;padding:7px 9px;font:600 12.5px inherit;font-family:inherit}'+
      '#ecCtxBar a{color:#c3d1e2;text-decoration:none;font-weight:600;font-size:12px;flex:0 0 auto}</style>'+
      '<a href="index.html">‹ Painel</a>'+
      '<span style="flex:0 0 auto;color:#7fd4a6">Vincular a um GHE?</span>'+
      '<select onchange="if(this.value){ location.href=location.pathname+\'?ghe=\'+this.value; }">'+opts+'</select>';
    document.body.insertBefore(div,document.body.firstChild);
  }

  function faixaContexto(c,aoSalvarLabel){
    const div=document.createElement('div');
    div.id='ecCtxBar';
    div.innerHTML=
      '<style>#ecCtxBar{position:sticky;top:0;z-index:60;background:#0d1824;color:#fff;display:flex;align-items:center;gap:10px;padding:9px 14px;font:600 12.5px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;border-bottom:2px solid #1f8a54}'+
      '#ecCtxBar .g{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
      '#ecCtxBar .g b{color:#7fd4a6}#ecCtxBar a{color:#c3d1e2;text-decoration:none;font-weight:600;font-size:12px;flex:0 0 auto}'+
      '#ecCtxBar button{flex:0 0 auto;background:#1f8a54;border:none;color:#fff;font:700 12px inherit;padding:7px 12px;border-radius:8px;cursor:pointer;font-family:inherit}</style>'+
      '<a href="index.html?ghe='+esc(c.ghe.id)+'">‹ Painel</a>'+
      '<div class="g">Avaliando: <b>'+esc(c.ghe.nome)+'</b> · '+esc(c.setor.nome)+'</div>'+
      (aoSalvarLabel?'<button onclick="ecSalvarNoGhe()">'+esc(aoSalvarLabel)+'</button>':'');
    document.body.insertBefore(div,document.body.firstChild);
    // vínculo automático: a ferramenta já sabe qual função/GHE está avaliando
    setTimeout(preencherTarefaDoGhe,0);
  }
  /* ---------- retorno automático à varredura após salvar ----------
     Corrige o fluxo: ferramenta disparada pela varredura → salvar →
     volta sozinha para a seção "Avaliações disparadas pela varredura".
     O overlay bloqueia o fundo (evita salvar duplicado por toque repetido)
     e oferece "＋ novo registro" para os métodos multi-tarefa (MULTI). */
  function salvouEVoltar(msg, novoLabel){
    const id=ctxId();
    if(!id){ toastOk(msg); return; }
    const old=document.getElementById('ecSaveNav'); if(old) old.remove();
    const dest='varredura.html?ghe='+encodeURIComponent(id)+'#gatilhos';
    let seg=4, timer=null;
    const ov=document.createElement('div'); ov.id='ecSaveNav';
    ov.innerHTML=
      '<style>#ecSaveNav{position:fixed;inset:0;z-index:200;background:rgba(13,24,36,.55);display:flex;align-items:flex-end;justify-content:center}'+
      '#ecSaveNav .card{background:#fff;width:100%;max-width:560px;border-radius:16px 16px 0 0;padding:18px 18px 22px;box-shadow:0 -8px 30px rgba(0,0,0,.3);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;animation:ecsn .18s ease-out}'+
      '@keyframes ecsn{from{transform:translateY(30px);opacity:.4}to{transform:translateY(0);opacity:1}}'+
      '#ecSaveNav .ok{display:flex;align-items:center;gap:9px;font:700 15px inherit;color:#15683e;margin-bottom:4px}'+
      '#ecSaveNav .ok .b{width:26px;height:26px;border-radius:50%;background:#e6f3ec;display:flex;align-items:center;justify-content:center;font-size:15px}'+
      '#ecSaveNav .sub{font:600 12.5px inherit;color:#5b7188;margin-bottom:14px}'+
      '#ecSaveNav button{width:100%;border:none;border-radius:11px;padding:13px;font:700 14px inherit;cursor:pointer;font-family:inherit}'+
      '#ecSaveNav .go{background:#1f8a54;color:#fff;margin-bottom:8px}'+
      '#ecSaveNav .stay{background:#eef3f7;color:#24435c}</style>'+
      '<div class="card">'+
        '<div class="ok"><span class="b">✓</span>'+esc(msg)+'</div>'+
        '<div class="sub">Voltando às avaliações da varredura em <b id="ecsnS">'+seg+'</b> s…</div>'+
        '<button class="go" id="ecsnGo">‹ Voltar à varredura agora</button>'+
        '<button class="stay" id="ecsnStay">＋ '+esc(novoLabel||'Continuar nesta ferramenta')+'</button>'+
      '</div>';
    document.body.appendChild(ov);
    const ir=()=>{ clearInterval(timer); location.href=dest; };
    document.getElementById('ecsnGo').onclick=ir;
    document.getElementById('ecsnStay').onclick=()=>{ clearInterval(timer); ov.remove(); };
    timer=setInterval(()=>{ seg--; const s=document.getElementById('ecsnS');
      if(s) s.textContent=seg; if(seg<=0) ir(); },1000);
  }

  function toastOk(msg){
    let t=document.getElementById('ecToast');
    if(!t){ t=document.createElement('div'); t.id='ecToast';
      t.style.cssText='position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:#12202e;color:#fff;padding:11px 18px;border-radius:10px;font:600 13.5px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;z-index:99;box-shadow:0 6px 20px rgba(0,0,0,.35);opacity:0;transition:opacity .2s;border-left:4px solid #1f8a54';
      document.body.appendChild(t); }
    t.textContent=msg; t.style.opacity='1';
    clearTimeout(t._h); t._h=setTimeout(()=>t.style.opacity='0',2600);
  }

  // Imagem com caminho duplo: tenta img/<id>.webp e depois <id>.webp na raiz
  window.ecImgAlt=function(img,modo){
    if(img.dataset.alt){ img.src=img.dataset.alt; img.removeAttribute('data-alt'); return; }
    if(modo==='parent'&&img.parentElement) img.parentElement.remove();
    else if(modo==='gap'&&img.parentElement){ img.parentElement.style.gap='0'; img.remove(); }
    else img.remove();
  };
  /* ================= MOTOR DE INVENTÁRIO (Bloco 1 · cálculo) ================= */
  // NC-04 · Severidade CENTRAL por TIPO de avaliação (Quadro 5): lombar=5 · MMSS=4 · psicossocial/carga mental=3
  // Quadro 9 (MM-001 Rev01): S5 SOMENTE com manuseio de carga ou vibração de
  // corpo inteiro (coluna toracolombar). Exposição EXCLUSIVAMENTE postural,
  // ainda que de tronco, é S4. Métodos de carga (NIOSH, KIM, LiFFT) → S5;
  // métodos posturais (REBA, OWAS) → S4 por padrão, eleváveis a S5 pelo RT
  // (segS) quando declarar componente de carga/VCI na tarefa avaliada.
  const SEV_METODO={ niosh:5, kimlhc:5, kimpp:5, lifft:5,            // manuseio de carga → S5
                     owas:4, reba:4,                                  // postural (sem carga declarada) → S4
                     rula:4, ocra:4, strain:4, shoulder:4, duet:4,    // MMSS → S4
                     rosa:4,     // sentada prolongada = exclusivamente postural → S4
                     nasatlx:3 };                                    // carga mental → S3
  const SEG_METODO={ niosh:'coluna lombar', kimlhc:'coluna lombar', kimpp:'coluna lombar',
                     lifft:'coluna lombar', owas:'tronco/corpo', reba:'corpo inteiro',
                     rula:'MMSS', ocra:'MMSS (punho)', strain:'MMSS (punho)',
                     shoulder:'ombro', duet:'punho/mão', rosa:'posto informatizado',
                     nasatlx:'carga mental' };
  // NC-01 + Regra 5 · Roteamento de instrumento por EIXO (bloqueia alocação cruzada)
  // Coerência gatilho ↔ eixo do resultado:
  // · ROSA avalia o POSTO INFORMATIZADO (17.6/17.7) — dispara por mobiliário
  //   → o resultado pertence ao eixo 1 (Mobiliário), não ao eixo 5.
  // · NASA-TLX é carga mental do posto — dispara por PI na organização
  //   (17.4.1 "f") → o resultado pertence ao eixo 4 (Organização).
  //   O eixo 6 fica exclusivo do rastreio psicossocial COPSOQ (fluxo externo).
  const EIXO_METODO={ niosh:5, kimlhc:5, kimpp:5, lifft:5,
                      owas:1, reba:1, rula:1, ocra:1, strain:1, shoulder:1, duet:1, rosa:1,
                      nasatlx:4 };
  // LINHA do inventário onde a gradação de cada método CONCENTRA (padrão AEP):
  // posturais/repetitivos → 1.13 (17.4.2) · levantar/carregar → 5.1 (17.5.1) ·
  // empurrar/puxar → 5.5 (17.5.3)
  const LINHA_METODO={ rosa:'1_12', rula:'1_12', reba:'1_12', owas:'1_12', ocra:'1_12',
                       strain:'1_12', shoulder:'1_12', duet:'1_12',
                       niosh:'5_0', kimlhc:'5_0', lifft:'5_0', kimpp:'5_4' };
  // Chave de segmento para dedupe/prevalência (NC-03): mesmo segmento anatômico
  const SEG_KEY={ niosh:'lombar', kimlhc:'lombar', kimpp:'lombar', lifft:'lombar', owas:'tronco',
                  reba:'corpo', rula:'mmss', ocra:'mmss', strain:'mmss',
                  shoulder:'ombro', duet:'punho', rosa:'posto', nasatlx:'mental' };

  // Régua oficial (Quadro 4, AEP Rev01): PC5 ≥ 20
  function classePC(nro){
    if(nro==null) return '';
    if(nro<=4) return 'PC1'; if(nro<=5.99) return 'PC2';
    if(nro<=12) return 'PC3'; if(nro<=19.99) return 'PC4'; return 'PC5';
  }
  // NC-05 + Regra 6 · cadeia completa: P = max(round(IE×FeC,2),1,00) · NRO = round(P×S,2)
  function calcNRO(ie, fec, s){
    const P = Math.max(Math.round(ie*fec*100)/100, 1.00);
    const NRO = Math.round(P*s*100)/100;
    return { p:P, nro:NRO };
  }

  function fmtN(n){ return (Math.round(n*10)/10).toString().replace('.',','); }

  /* ========== Seção 4.8 · CLASSIFICADOR DE REGIME (filtro ANTES da Regra PN) ==========
     O CÁLCULO é decidido pela NATUREZA DO REQUISITO, nunca pela resposta do checklist.
     · normativo      = requisito objetivo/prescritivo (presença/ausência):
                        mobiliário/regulagens 17.6.x (eixo 1) e dispositivos/
                        comandos 17.7.x (eixo 2). Desvio → Regra PN: P=5,00,
                        SEM IE/FeC (NR-01 1.5.4.4.5.1), S=Quadro 9, NRO=P×S (≥PC4).
     · desempenho     = exposição MENSURÁVEL: eixo 3 ambiental (iluminância
                        17.8.1/17.8.2/17.8.3 c/c NHO 11 — PARÂMETRO ÚNICO — ·
                        ruído/calor 17.8.4 c/c NBR 10152) e famílias do eixo 5
                        (método → IE → P=IE×FeC → S → NRO → PC). Não medido =
                        'Pendente de medição'. NUNCA NC por presença/ausença.
     · psicossocial   = eixo 4 INTEIRO (17.4.x — requisitos de meio/resultado,
                        juízo de desempenho organizacional) + eixo 6. Fluxo:
                        COPSOQ II (P75→IE) ou IEq · S=Quadro 5 POR DIMENSÃO
                        (2–5, nunca chapado). Sem COPSOQ = 'Pendente COPSOQ'.
                        PROIBIDO: P máxima, NC normativa, S fixo.
     · fora_escopo    = NÃO entra na matriz ergonômica: agentes físicos como
                        risco à saúde (NR-15/NR-09 → PGR) e piso/estrutura
                        (NR-08/segurança). Só remessa registrada. Sem PC, sem NC.
     · dupla          = 17.6.3 "b" (item 1.3): NC normativa + elegível a método.
     GUARD-RAIL: P=5,00 SÓ pode nascer de regime normativo/dupla (ou NC
     comprovada POR MEDIÇÃO no regime de desempenho). Qualquer outra origem
     é bloqueada e acusada como inconsistência. */
  const FORA_ESCOPO_NOTA={
    '3_5':'Nocividade de agentes físicos remetida ao PGR (NR-09 e NR-15), por partição de escopo. Remessa registrada.',
    '4_6':'Percepção sobre a relação de trabalho: remessa à AEP de Fatores de Risco Psicossociais (COPSOQ II). Remessa registrada.'
  };
  // Linhas de MEDIÇÃO do eixo 3 (regime de desempenho): 3.1–3.3 iluminância
  // (parâmetro único), 3.4 ruído, 3.5 térmico. Demais linhas do eixo 3 são
  // requisitos verificáveis (normativo). 3.9/3.10 REMETEM à 3.4 quando esta
  // estiver graduada (mesma fonte física — cap. 9 "a").
  const E3_DESEMPENHO=['3_0','3_1','3_2','3_3','3_4'];
  const REMISSAO_RUIDO=['3_7','3_8'];   // 3.8 (17.8.4) e 3.9 (17.8.4.1) → Graduado no item 3.4
  // 17.8.1 (iluminação) · 17.8.2 (ofuscamento) · 17.8.3 (iluminância) = o MESMO
  // parâmetro físico, caracterizado UMA única vez pela luximetria NHO 11.
  const GRUPO_ILUMINANCIA=['3_0','3_1','3_2'];
  // 1.4 (17.6.3 "c" — regra: zona de alcance manual) e 1.7 (17.6.3.1 — exceção:
  // zona de alcance máximo) descrevem a MESMA disposição física sob dois ângulos.
  // Ambos PI com a MESMA evidência registrada → UM segmento (evita NC redundante).
  // Evidências distintas (observações diferentes) → dois segmentos, como hoje.
  const GRUPO_ALCANCE=['1_3','1_6'];
  /* ---- EIXO 4 · Ordem RT 17/07/2026: AVALIAÇÃO DIRETA (como o eixo 3) ----
     A natureza do que a pergunta MEDE decide a via:
     · fato organizacional OBJETIVO (presença/ausência verificável: pausa
       computada? 2 medidas implementadas? saída fisiológica livre? registro
       formal de orientação?) → 'normativo': desvio = NC, P máx (1.5.4.4.5.1).
     · fato observável GRADUÁVEL sem limiar objetivo (metas, ritmo, monotonia,
       jornada, pressão de tempo, exigência cognitiva, avaliação de desempenho)
       → 'ieq': o RT constata e PONTUA IEq (IE 1–5) → P=IE×FeC → S → NRO → PC.
       NUNCA P máxima automática.
     · PERCEPÇÃO SUBJETIVA do trabalhador (controle/autonomia percebida,
       relações) → 'psicossocial': caracterização pelo COPSOQ II (Eixo 6) —
       não se constata olhando o posto. No checklist atual: 4.9 (17.4.1 "d")
       e 4.7 (item que o próprio texto remete ao Eixo 6). */
  const REGIME_E4={
    '4_4' :'normativo',   // 4.5  pausas computadas (17.4.3.1 "a") — árvore do 17.4.3
    '4_10':'normativo',   // 4.11 ≥ 2 medidas (17.4.3.1) — árvore
    '4_11':'normativo',   // 4.12 pausas fora do posto (17.4.3.2) — árvore
    '4_12':'normativo',   // 4.13 saída fisiológica (17.4.3.3) — comando autônomo
    '4_13':'normativo',   // 4.14 avaliação de desempenho considera a saúde (17.4.4)
    '4_14':'normativo',   // 4.15 orientação dos superiores (17.4.7)
    '4_15':'normativo',   // 4.16 espaços suficientes (17.4.6)
    '4_16':'normativo',   // 4.17 sem movimentos bruscos de impacto (17.4.3 "b")
    '4_17':'normativo',   // 4.18 sem uso excessivo de força (17.4.3 "c")
    '4_18':'normativo',   // 4.19 pausas/alternância obrigatórias (17.4.3.1.1) — árvore
    '4_19':'normativo'    // 4.20 concepção do posto (17.4.5)
    // 4_6 (4.7): remessa psicossocial via FORA_ESCOPO_NOTA
    // demais (4.1–4.4, 4.6, 4.8–4.10): fatores graduáveis → IEq
  };
  function regimeItem(eixo,i){
    const e=String(eixo), k=e+'_'+i;
    if(e==='6') return 'psicossocial';
    if(FORA_ESCOPO_NOTA[k]) return 'fora_escopo';           // 3.6 · 4.7 (remessas fixas)
    if(e==='4') return REGIME_E4[k]||'ieq';
    if(e==='3') return E3_DESEMPENHO.indexOf(k)>=0?'desempenho':'normativo';
    if(e==='5') return 'desempenho';                        // linhas do 17.5: método via triagem
    if(k==='1_2') return 'dupla';                           // 17.6.3 "b"
    if(k==='1_12') return 'concentradora';                  // 1.13 · 17.4.2
    return 'normativo';                                     // eixos 1 e 2
  }

  // Extrai [{cargo,h,m}] de um texto livre de funções. Aceita separadores
  // · , ; e quebras de linha. Reconhece "2H", "1M", "2H/1M", "3 H", "H2" etc.
  function parseFuncoesTexto(txt){
    if(!txt||!txt.trim()) return [];
    const partes=txt.split(/\s*[·;\n]\s*|\s{2,}/).map(x=>x.trim()).filter(Boolean);
    const out=[];
    partes.forEach(p=>{
      // captura ocorrências de número+H e número+M (ou H+número), em qualquer ordem
      let h=0,m=0,achou=false;
      const reH=/(\d+)\s*H\b|\bH\s*[:=]?\s*(\d+)/ig;
      const reM=/(\d+)\s*M\b|\bM\s*[:=]?\s*(\d+)/ig;
      let mm;
      while((mm=reH.exec(p))){ h+=parseInt(mm[1]||mm[2]||0)||0; achou=true; }
      while((mm=reM.exec(p))){ m+=parseInt(mm[1]||mm[2]||0)||0; achou=true; }
      // cargo = texto sem os tokens de contagem
      let cargo=p.replace(/\d+\s*[HM]\b/ig,'').replace(/\b[HM]\s*[:=]?\s*\d+/ig,'')
                 .replace(/[\/|]+/g,' ').replace(/\s{2,}/g,' ').trim().replace(/[·,;]+$/,'').trim();
      if(cargo||achou) out.push({cargo:cargo||'(função)', h:h||'', m:m||''});
    });
    return out;
  }

  // Constrói o dataset do inventário a partir do que já está no GHE
  function montarInventario(gheId){
    const f=findGhe(gheId); if(!f) return null;
    const g=f.ghe, res=g.resultados||{}, resp=g.resp||{}, inv=g.inv||{};
    if(!g.inv) g.inv=inv; // garante persistência dos defaults
    // fim do retrabalho: identificação pré-preenchida com o que o app JÁ SABE
    // (setor e função vêm do cadastro; atividade e data vêm da varredura).
    // O RT pode sobrescrever tudo — os defaults só entram quando vazio.
    if(!inv.descSetor) inv.descSetor=f.setor.nome||'';
    if(!inv.descAtividade) inv.descAtividade=g.descAtiv||'';
    if(!inv.dataAval) inv.dataAval=(g.varreduraResumo&&g.varreduraResumo.quando)||'';
    // Funções: se o RT não montou o array estruturado, tenta extrair do texto livre
    // g.funcoes (ex.: "Faturista 2H/1M · Auxiliar 3H/1M") — H/M por cargo.
    if(!inv.funcoes||!inv.funcoes.length||!(inv.funcoes.some(x=>(x.cargo||'').trim()))){
      const parsed=parseFuncoesTexto(g.funcoes||'');
      inv.funcoes = parsed.length ? parsed
        : [{cargo:g.nome||'',h:(inv.funcoes&&inv.funcoes[0]&&inv.funcoes[0].h)||'',m:(inv.funcoes&&inv.funcoes[0]&&inv.funcoes[0].m)||''}];
    }
    const famMarcada=(cod)=>{ const r=resp[cod]; return !!(r&&(r.F||r.D||r.Fo)); };
    const eixoTemFam=(nEixo)=>Object.keys(resp).some(k=>k.indexOf('T'+nEixo+'_')===0&&famMarcada(k));

    // --- reunir resultados das ferramentas (com IE) ---
    const bruto=metodosDoGhe(g).filter(m=>m.ie!=null).map(m=>({id:m.id,nome:m.nome,tarefa:m.tarefa,ie:+m.ie,veredito:m.veredito||m.risco||'',segS:m.segS,segDom:m.segDom,segJust:m.segJust,segKeyQ9:m.segKeyQ9}));
    // NIOSH tem lógica própria (IL→IE)
    function ilParaIE(il){ if(il==null)return null; if(il<=1)return 1; if(il<=2)return 3; if(il<=3)return 4; return 5; }
    arr(res,'niosh').forEach(n=>{
      let ie=n.ie;
      const ilNum=(n.il===Infinity||n.inviavel)?null:n.il;
      if(ie==null){ const il=(n.il===Infinity||n.inviavel)?99:n.il; ie=ilParaIE(il); }
      const ilTxt = ilNum!=null ? ('IL '+((''+ilNum).replace('.',','))) : (n.inviavel?'IL inviável':'IL —');
      if(ie!=null) bruto.push({id:'niosh',nome:'NIOSH',tarefa:n.tarefa,ie:+ie,
        veredito:'NIOSH · '+ilTxt});
    });

    // --- FeC conforme Quadro 3 do MM-001 Rev01 (capítulo 6) ---
    // Escada completa: 1,00 (ineficaz/inexistente) · 0,75 (baixa) · 0,50
    // (média) · 0,25 (alta) · 0,10 (controle pleno), aplicável a TODO o
    // regime instrumental biomecânico (seção 4.1). Duas travas do Manual:
    // · medida sem gestão documentada NÃO autoriza redução — "eficácia não
    //   demonstrada não é eficácia presumida" → 1,00;
    // · redução abaixo de 1,00 exige justificativa de enquadramento na linha
    //   (critério do Quadro 3) — sem justificativa, o motor força 1,00.
    // Trava adicional (cap. 9 "a"): determinante já pontuada no escore nativo
    // do método não reduz FeC de novo (dupla contagem vedada) — declarar no
    // enquadramento qual controle está sendo ponderado e por que o método
    // não o captura.
    const FEC_Q3=[1.00,0.75,0.50,0.25,0.10];
    function fecOpts(id){ return FEC_Q3.slice(); }
    function fecJust(id){ const c=(inv.campos||{})['fec:'+id]; return (c&&c.just)||''; }
    function fecDe(id){
      const c=(inv.campos||{})['fec:'+id];
      const v=(c&&c.fec!=null)?+c.fec:1.00;
      if(FEC_Q3.indexOf(v)<0) return 1.00;
      if(v<1.00 && !fecJust(id).trim()) return 1.00;   // enquadramento não declarado → não reduz
      return v;
    }

    // Quadro 9 Rev01: S pelo SEGMENTO × NATUREZA — mobiliário (eixo 1) é
    // exposição exclusivamente postural da coluna → S4 (S5 exige carga/vibração,
    // caso em que o RT justifica severidade diversa na ficha, regra do Quadro 5/9).
    const S_NC={1:4,2:4,3:2,4:3,5:5,6:3};   // eixo 5 (manuseio de carga): coluna toracolombar → S5 (Quadro 9)
    // Possíveis danos das NC: agora direcionados no anexo de campos pela
    // fonte única DANOS_Q9 (Quadro 9/Quadro 5 da AEP, LDRT) — sem trinca.

    // --- resultado registrado em eixo marcado N/A = INCONSISTÊNCIA ---
    // Eixo N/A não foi avaliado: não pode receber classe. O resultado fica
    // FORA do cálculo (segmentos, AET, plano) e o app acusa a pendência para
    // o RT resolver: desmarcar o N/A na varredura OU excluir o resultado.
    const _naSet=g.eixoNA||{};
    const inconsistencias=[];
    const brutoValido=bruto.filter(m=>{
      const ex=EIXO_METODO[m.id]||5;
      if(_naSet[ex]){
        inconsistencias.push({eixo:ex, txt:m.nome+(m.tarefa&&m.tarefa!=='—'?' ('+m.tarefa+')':'')+
          ' está registrado no eixo '+ex+', que foi marcado N/A na varredura. Desmarque o N/A (se o eixo se aplica) ou exclua o resultado (se não se aplica). Enquanto isso, este resultado NÃO entra no cálculo.'});
        return false;
      }
      return true;
    });

    // --- calcular cadeia completa (NC-05) por resultado ---
    const todos=brutoValido.map(m=>{
      // ITEM 6 OS — REBA/OWAS: severidade e segmento decididos pelo RT no
      // registro (Quadro 9) prevalecem sobre o mapa fixo; rótulo nunca "corpo inteiro".
      const S=(m.segS!=null?+m.segS:(SEV_METODO[m.id]!=null?SEV_METODO[m.id]:4)), IE=+m.ie||0, FeC=fecDe(m.id);
      const c=calcNRO(IE,FeC,S);
      return { id:m.id, linha:LINHA_METODO[m.id]||null, segKey:(m.segKeyQ9||SEG_KEY[m.id]||m.id), eixo:EIXO_METODO[m.id]||5,
               seg:(m.segDom||SEG_METODO[m.id]||m.nome), metodo:m.nome, tarefa:m.tarefa, segJust:(m.segJust||''),
               ie:IE, fec:FeC, fecOpts:fecOpts(m.id), fecJust:fecJust(m.id),
               p:c.p, s:S, nro:c.nro, pc:classePC(c.nro), veredito:m.veredito };
    });

    // --- NC-03 + Regra 3 · dedupe por segmento: prevalece o PIOR NRO; demais viram complementares ---
    const porSeg={};
    todos.forEach(t=>{ (porSeg[t.eixo+'|'+t.segKey]=porSeg[t.eixo+'|'+t.segKey]||[]).push(t); });
    const segmentos=[]; const complementares=[];
    Object.values(porSeg).forEach(grupo=>{
      grupo.sort((a,b)=>b.nro-a.nro);
      const principal=grupo[0];
      principal.compl=grupo.slice(1);                 // complementares anexados à principal (p/ nota)
      segmentos.push(principal);                       // pior prevalece
      grupo.slice(1).forEach(x=>complementares.push(x)); // também na lista geral (rastreio)
    });
    segmentos.sort((a,b)=>b.nro-a.nro);

    // --- NC-02 + Regra 2 · herança do pior NRO POR EIXO (linhas PI fora da herança) ---
    // ---------- Descumprimento normativo — MM-001 Rev01, capítulo 9 ----------
    // A Regra PN (P=5,00 automático) da Rev00 foi REVOGADA. Regras vigentes:
    // (a) determinante já pontuada pelo escore nativo do método aplicado →
    //     dupla contagem VEDADA: a linha é remetida ("Graduado no item do
    //     método"), sem segmento próprio;
    // (b) piso PC3: a linha que concentra descumprimento expresso não
    //     classifica ABAIXO de PC3, ainda que o número dê menos — o piso
    //     eleva a classe, nunca altera P;
    // (c) descumprimento fora do alcance do método → gradação descritiva
    //     subsidiária (seção 5.8): P direto pelo enquadramento do Quadro 1
    //     (declarado e justificado pelo RT), IE e FeC = N/A, S pelo Quadro 9.
    // Determinantes capturadas pelo escore do ROSA (cadeira, regulagens,
    // plano, espaço, apoio plantar, monitor, teclado/mouse, portátil):
    const DET_ROSA=['1_0','1_2','1_4','1_7','1_8','1_14','1_15','1_16','1_17','2_1','2_2','2_3'];
    const rosaAplicado=arr(res,'rosa').length>0;
    const remetidos=[];   // alínea (a): PI graduado no método — sai da matriz própria
    EIXOS.forEach(E=>{
      if(E.tipo==='triagem'||!E.itens) return;
      if(!['1','2','3','4'].includes(String(E.n))) return;
      if(g.eixoNA&&g.eixoNA[E.n]) return;
      E.itens.forEach((it,i)=>{
        const r=resp[E.n+'_'+i]||{};
        const reg=regimeItem(E.n,i);
        if(r.v!=='PI'||(reg!=='normativo'&&reg!=='dupla')) return;
        const _k=E.n+'_'+i;
        const num=((it.x||'').match(/^(\d+\.\d+)/)||[,''])[1]||(E.n+'.'+(i+1));
        // (a) dupla contagem vedada: determinante do ROSA com ROSA aplicado
        if(reg==='concentradora') return;   // 1.13: recebe métodos, não é checklist
        if(rosaAplicado && DET_ROSA.indexOf(_k)>=0){
          remetidos.push({key:_k, item:num, ref:(it.r||''), alvo:'1.13',
            txt:'Graduado no item 1.13 — a inadequação integra o escore nativo do método aplicado ao posto; dupla contagem vedada (MM-001, cap. 9 "a"). O descumprimento compõe a fonte geradora da linha 1.13.'});
          return;
        }
        // 3.9/3.10 remetem à 3.4 quando o ruído estiver graduado (mesma fonte física)
        if(REMISSAO_RUIDO.indexOf(_k)>=0 && segmentos.some(s=>s.ncKey==='3_3')){
          remetidos.push({key:_k, item:num, ref:(it.r||''), alvo:'3.4',
            txt:'Graduado no item 3.4 — mesma fonte física do ruído de fundo já caracterizada por medição; a linha registra o perigo identificado com remissão (regime da seção 4.3).'});
          return;
        }
        // --- GRUPO_ALCANCE: uma evidência física, um lançamento ---
        let _cobre=null;
        if(_k===GRUPO_ALCANCE[0]||_k===GRUPO_ALCANCE[1]){
          const _outro=resp[_k===GRUPO_ALCANCE[0]?GRUPO_ALCANCE[1]:GRUPO_ALCANCE[0]]||{};
          const _mesma=_outro.v==='PI'&&(_outro.obs||'').trim()===(r.obs||'').trim();
          if(_mesma&&_k===GRUPO_ALCANCE[1]) return;          // já coberto pelo 1.4
          if(_mesma) _cobre=GRUPO_ALCANCE.slice();
        }
        // (c) seção 5.8: P pelo enquadramento descritivo do Quadro 1, do RT.
        const c58=(inv.campos||{})['pn:'+_k]||{};
        const P=(c58.p>=1&&c58.p<=5)?Math.round(+c58.p*100)/100:3.00;   // padrão: 3 (Quadro 1 — falhas parciais nos controles)
        const pnPend=!(c58.p>=1&&c58.p<=5);
        const S=S_NC[E.n]||3;
        const nro=Math.round(P*S*100)/100;
        // (b) piso PC3, com registro de que foi aplicado
        let pc=classePC(nro), pisoAplicado=false;
        if(pc==='PC1'||pc==='PC2'){ pc='PC3'; pisoAplicado=true; }
        const registroVar=(r.obs||'').trim();   // rastreabilidade — nunca vira causa/tarefa
        segmentos.push({ id:'nc', tipo:'nc', ncKey:_k, segKey:'nc:'+_k, eixo:+E.n,
          cobre:_cobre||undefined,
          seg:_cobre?'Itens 1.4 e 1.7 · Zona de alcance (parâmetro único)':'Item '+num,
          metodo:_cobre?'Gradação descritiva 5.8 (17.6.3 “c” c/c 17.6.3.1)':'Gradação descritiva 5.8 ('+(it.r||'')+')',
          tarefa:'—', registroVar, ie:null, fec:null, fecOpts:[], fecJust:'',
          p:P, s:S, nro:nro, pc:pc, pisoAplicado, pnPend, pnJust:(c58.just||''),
          veredito:'Descumprimento de requisito expresso — gradação descritiva (MM-001, seção 5.8): P '
            +P.toFixed(2).replace('.',',')+' pelo enquadramento do Quadro 1'
            +(c58.just?' — '+c58.just:(pnPend?' — enquadramento padrão (Moderada): ajustar e justificar na ficha':''))
            +(pisoAplicado?' · classe elevada ao piso PC3 (cap. 9 "b")':'') });
      });
    });

    // ---------- EIXO 4 · AVALIAÇÃO DIRETA por IEq (Ordem RT 17/07/2026) ----------
    // Fator graduável sem limiar objetivo: o RT constata em campo e PONTUA
    // IEq (IE 1–5, Quadro 8) + S (Quadro 5, 2–5; padrão 3 organizacional).
    // FeC travado em 1,00 (regra 5.6.1 — sem exceção do Quadro 10 para IEq).
    // Sem pontuação lançada, o item fica "IEq a pontuar" (nunca COPSOQ, nunca P máx).
    (function(){
      const E4=EIXOS.find(E=>String(E.n)==='4');
      if(!E4||(g.eixoNA&&g.eixoNA['4'])) return;
      E4.itens.forEach((it,i)=>{
        const k='4_'+i, r=resp[k]||{};
        if(r.v!=='PI'||regimeItem('4',i)!=='ieq') return;
        const c=(inv.campos||{})['ieq:'+k]||{};
        if(c.ie==null||!(+c.ie>=1&&+c.ie<=5)) return;      // ainda não pontuado → pendência informativa
        const IE=+c.ie, S=(+c.s>=2&&+c.s<=5)?+c.s:3, FeC=1.00;
        const cc=calcNRO(IE,FeC,S);
        const num=((it.x||'').match(/^(\d+\.\d+)/)||[,''])[1]||('4.'+(i+1));
        segmentos.push({ id:'ieq', tipo:'ieq', ieqKey:k, segKey:'ieq:'+k, eixo:4,
          seg:'Item '+num, metodo:'Avaliação direta — IEq qualitativo ('+(it.r||'17.4')+')',
          tarefa:'—', registroVar:(r.obs||'').trim(), ie:IE, fec:FeC, fecOpts:[1.00], fecJust:'',
          ieqJust:(c.just||''),
          p:cc.p, s:S, nro:cc.nro, pc:classePC(cc.nro),
          veredito:'IEq '+IE+' pontuado pelo RT (observação/entrevista/registro)'+(c.just?' — '+c.just:'') });
      });
    })();


    // ---------- Regime ambiental de conforto — MM-001 Rev01, seções 4.2/5.2 ----------
    // IE e FeC = N/A; a PROBABILIDADE vem da MAGNITUDE DO DESVIO (Quadro 10):
    //   Iluminância (medido ÷ referência): ≥100%→P1 · ≥70%→P2 · ≥40%→P3 · ≥20%→P4 · <20%→P5
    //   Ruído (excedente sobre referência + tolerância de 5 dB): 0→P1 · ≤5→P2 · ≤10→P3 · ≤20→P4 · >20→P5
    //   Temperatura (desvio da faixa 18–25 °C): 0→P1 · ≤2→P2 · ≤4→P3 · ≤8→P4 · >8→P5
    // S pelo Quadro 9: função visual S2 · conforto acústico S2 · conforto
    // térmico S1 (desvio em parâmetro único, sem verbalização) ou S2 (mais de
    // um parâmetro OU verbalização registrada). Umidade/velocidade fora da
    // faixa sem desvio de temperatura: gradação descritiva 5.8 (P do RT).
    // Piso PC3 (cap. 9 "b"): a linha concentra descumprimento expresso
    // (17.8.3 c/c NHO-11 · 17.8.4) — não classifica abaixo de PC3.
    function pQ10Ilum(r){ if(r>=1)return 1; if(r>=0.7)return 2; if(r>=0.4)return 3; if(r>=0.2)return 4; return 5; }
    function pQ10Ruido(e){ if(e<=0)return 1; if(e<=5)return 2; if(e<=10)return 3; if(e<=20)return 4; return 5; }
    function pQ10Temp(d){ if(d<=0)return 1; if(d<=2)return 2; if(d<=4)return 3; if(d<=8)return 4; return 5; }
    // Umidade relativa: desvio em pontos percentuais sobre o limite mais
    // próximo da faixa da RE 09/2003 (verão 40 a 65% · inverno 35 a 65%).
    function pQ10Umid(pp){ if(pp<=0)return 1; if(pp<=5)return 2; if(pp<=10)return 3; if(pp<=20)return 4; return 5; }
    // Velocidade do ar: múltiplo da referência de 0,25 m/s (RE 09/2003).
    function pQ10Vel(v){ if(v<=0.25)return 1; if(v<=0.50)return 2; if(v<=1.00)return 3; if(v<=2.00)return 4; return 5; }
    function desvioUmid(u,estacao){
      const piso=(String(estacao||'verao').indexOf('inver')>=0)?35:40, teto=65;
      if(!isFinite(u)) return null;
      if(u>teto) return Math.round((u-teto)*10)/10;
      if(u<piso) return Math.round((piso-u)*10)/10;
      return 0;
    }
    // Piso PC3 (cap. 9 "b"): incide SOMENTE sobre linha que caracterize
    // descumprimento de REQUISITO EXPRESSO. Iluminância (17.8.3 c/c NHO 11),
    // ruído (17.8.4.1.1) e temperatura do ar (17.8.4.2, faixa 18 a 25 °C) têm
    // requisito expresso. Umidade relativa e velocidade do ar não têm número
    // na NR-17: o parâmetro vem de referência técnica adotada por remissão
    // (RE 09/2003), e o desvio classifica pelo cálculo, sem elevação.
    function pisoPC3(nro,expresso){
      let pc=classePC(nro);
      if(expresso===false) return {pc, piso:false};
      const piso=(pc==='PC1'||pc==='PC2');
      return {pc:piso?'PC3':pc, piso};
    }
    (function(){
      const na3=g.eixoNA&&g.eixoNA['3']; if(na3) return;
      const ilum=arr(res,'iluminancia');
      const iluNC=ilum.filter(x=>/N[ÃA]O/i.test(x.veredito||''));
      const piIlum=GRUPO_ILUMINANCIA.some(k=>(resp[k]||{}).v==='PI');
      if(piIlum&&iluNC.length){
        // pior razão medido/exigido entre os ambientes NC alimenta o Quadro 10
        let piorRazao=null;
        iluNC.forEach(x=>{ const im=parseFloat(x.im), ex=parseFloat(x.exigido);
          if(isFinite(im)&&isFinite(ex)&&ex>0){ const rz=im/ex; if(piorRazao==null||rz<piorRazao) piorRazao=rz; } });
        const P=(piorRazao!=null)?pQ10Ilum(piorRazao):3;   // sem números no registro: enquadramento Moderado a revisar
        const S=2;                                          // Quadro 9: função visual
        const nro=Math.round(P*S*100)/100;
        const cls=pisoPC3(nro,true);
        const _med=iluNC.map(x=>{const im=(x.im!=null&&x.im!=='')?x.im:null; const ex=(x.exigido!=null&&x.exigido!=='')?x.exigido:null;
          return (x.ambiente?x.ambiente+': ':'')+(im!=null?im+' lux':'—')+(ex!=null?' (mín. '+ex+' lux)':'');}).join(' · ');
        segmentos.push({ id:'nc', tipo:'nc', medicao:true, ncKey:'3_2', segKey:'nc:3_2', eixo:3, cobre:GRUPO_ILUMINANCIA.slice(),
          seg:'Itens 3.1–3.3 · Iluminância (parâmetro único)', metodo:'Regime ambiental · Quadro 10 (NHO 11 · 17.8.3)',
          tarefa:iluNC.map(x=>x.ambiente||'ambiente').join('; '),
          escore:_med||null, valorMedido:_med||null, unidade:'lux',
          ie:null, fec:null, fecOpts:[], fecJust:'',
          p:P, s:S, nro, pc:cls.pc, pisoAplicado:cls.piso,
          veredito:'Iluminância abaixo do mínimo do Quadro 1 em '+iluNC.length+' de '+ilum.length+' ambiente(s): '+(_med||'ver laudo NHO 11')
            +(piorRazao!=null?' · desvio: '+Math.round(piorRazao*100)+'% da referência → P '+P+' (Quadro 10)':' · desvio não numérico no registro → P 3 provisório, revisar')
            +(cls.piso?' · classe elevada ao piso PC3 (cap. 9 "b")':'') });
      }
      const conf=res.conforto;
      const confNC=conf&&/N[ÃA]O/i.test(conf.global||conf.veredito||'');
      // sinais de qual parâmetro está NC: badge do módulo ('no'), dado medido
      // presente ou menção no texto do veredito
      const sinalRuido=confNC&&( conf.ruido==='no'
        || /ru[ií]do|ac[úu]stic/i.test(conf.global||conf.veredito||'')
        || (isFinite(parseFloat(conf.ruidoMedido)) && conf.calor!=='no') );
      // sinal térmico: badge do módulo, menção no texto OU desvio numérico
      // apurado em qualquer dos três parâmetros do 17.8.4.2 (a leitura passou
      // a ser numérica, então o texto deixou de ser a única porta)
      const _tN=parseFloat(conf&&conf.tempAr), _uN=parseFloat(conf&&conf.umid), _vN=parseFloat(conf&&conf.velMed);
      const _desvioTermoNum=(isFinite(_tN)&&(_tN<18||_tN>25))
        || (isFinite(_uN)&&desvioUmid(_uN,conf&&conf.umidEstacao)>0)
        || (isFinite(_vN)&&_vN>0.25);
      const sinalTermo=confNC&&(conf.calor==='no'||_desvioTermoNum||/temperatura|umidade|velocidade|t[ée]rmic|calor/i.test(conf.global||conf.veredito||''));
      // 3.4 · ruído de fundo (Quadro 10, coluna do excedente)
      if(confNC&&(resp['3_3']||{}).v==='PI'&&sinalRuido){
        const med=parseFloat(conf.ruidoMedido), ref=parseFloat(conf.ruidoRef);
        let P=3, detalhe=' · excedente não numérico no registro → P 3 provisório, revisar';
        if(isFinite(med)&&isFinite(ref)){ const exc=Math.round((med-(ref+5))*10)/10;
          P=pQ10Ruido(exc); detalhe=' · excedente de '+String(exc).replace('.',',')+' dB sobre (referência + 5 dB de tolerância) → P '+P+' (Quadro 10)'; }
        const S=2;                                          // Quadro 9: conforto acústico
        const nro=Math.round(P*S*100)/100; const cls=pisoPC3(nro,true);
        const _v=(conf.ruidoMedido?conf.ruidoMedido+' dB(A)'+(conf.ruidoRef?(' (ref. '+conf.ruidoRef+' + 5 dB)'):''):(conf.ruido||''));
        segmentos.push({ id:'nc', tipo:'nc', medicao:true, ncKey:'3_3', segKey:'nc:3_3', eixo:3,
          seg:'Item 3.4 · Ruído de fundo', metodo:'Regime ambiental · Quadro 10 (NBR 10152 · 17.8.4.1.1)',
          tarefa:'—', escore:(_v&&String(_v).trim())||null, valorMedido:(_v&&String(_v).trim())||null,
          ie:null, fec:null, fecOpts:[], fecJust:'',
          p:P, s:S, nro, pc:cls.pc, pisoAplicado:cls.piso,
          veredito:'Ruído de fundo acima da referência'+(_v?(' ('+_v+')'):'')+detalhe+(cls.piso?' · piso PC3 (cap. 9 "b")':'') });
      }
      // 3.5 · conforto térmico — Quadro 10, três parâmetros (temperatura do
      // ar, umidade relativa e velocidade do ar). P = pior entre os
      // parâmetros medidos. S pelo Quadro 9: 1 com desvio em parâmetro único
      // sem verbalização, 2 com desvio em mais de um dos três ou verbalização
      // registrada. Piso PC3 só quando o desvio alcançar a temperatura, único
      // dos três com requisito numérico expresso na NR-17.
      if(confNC&&(resp['3_4']||{}).v==='PI'&&sinalTermo){
        const t_=parseFloat(conf.tempAr);
        const u_=parseFloat(conf.umid);
        const v_=parseFloat(conf.velMed);
        const est=conf.umidEstacao||'verao';
        const desvT=isFinite(t_)?Math.round(Math.max(18-t_,t_-25)*10)/10:null;
        const desvU=desvioUmid(u_,est);
        const partes=[], medidos=[];
        let P=1, expresso=false, nDesvio=0;
        if(desvT!=null){ const p=pQ10Temp(Math.max(desvT,0)); medidos.push('temperatura');
          if(desvT>0){ nDesvio++; expresso=true; partes.push('temperatura do ar com desvio de '+String(desvT).replace('.',',')+' °C da faixa de 18 a 25 °C → P '+p); }
          P=Math.max(P,p); }
        if(desvU!=null){ const p=pQ10Umid(desvU); medidos.push('umidade relativa');
          if(desvU>0){ nDesvio++; partes.push('umidade relativa com desvio de '+String(desvU).replace('.',',')+' p.p. da faixa da RE 09/2003 ('+(String(est).indexOf('inver')>=0?'inverno, 35 a 65%':'verão, 40 a 65%')+') → P '+p); }
          P=Math.max(P,p); }
        if(isFinite(v_)){ const p=pQ10Vel(v_); medidos.push('velocidade do ar');
          if(v_>0.25){ nDesvio++; partes.push('velocidade do ar de '+String(v_).replace('.',',')+' m/s sobre a referência de 0,25 m/s → P '+p); }
          P=Math.max(P,p); }
        if(!partes.length){
          // conforto acusou NC mas nenhum parâmetro numérico caracterizou o
          // desvio: não se classifica o que não foi medido (Regra VOASEG)
          P=3; partes.push('parâmetro em desvio sem valor numérico no registro → P 3 provisório, revisar o laudo');
        }
        const verbalizou=!!((inv.verbalizacao||'').trim());
        const S=(nDesvio>1||verbalizou)?2:1;                // Quadro 9 · regra do térmico
        const nro=Math.round(P*S*100)/100;
        const cls=pisoPC3(nro,expresso);
        const _v=[isFinite(t_)?t_+' °C':'', isFinite(u_)?'UR '+u_+'%':'', isFinite(v_)?v_+' m/s':''].filter(Boolean).join(' · ');
        const faltam=[isFinite(t_)?'':'temperatura', isFinite(u_)?'':'umidade relativa', isFinite(v_)?'':'velocidade do ar'].filter(Boolean);
        if(faltam.length) inconsistencias.push({eixo:3, txt:'Item 3.5: '+faltam.join(' e ')+' sem valor registrado. O item 17.8.4.2 alcança os três parâmetros e o método declara termo-higro-anemômetro: complete a medição antes de emitir.'});
        segmentos.push({ id:'nc', tipo:'nc', medicao:true, ncKey:'3_4', segKey:'nc:3_4', eixo:3,
          seg:'Item 3.5 · Conforto térmico', metodo:'Regime ambiental · Quadro 10 (17.8.4.2 c/c RE ANVISA nº 9/2003)',
          tarefa:'—', escore:(_v||null), valorMedido:(_v||null),
          ie:null, fec:null, fecOpts:[], fecJust:'',
          p:P, s:S, nro, pc:cls.pc, pisoAplicado:cls.piso,
          veredito:'Parâmetro térmico fora da referência: '+partes.join('; ')
            +' · S '+S+' ('+(S===2?(nDesvio>1?'desvio em mais de um parâmetro':'verbalização de desconforto registrada'):'parâmetro único em desvio, sem verbalização')+')'
            +(cls.piso?' · classe elevada ao piso PC3 (cap. 9 "b")':(expresso?'':' · sem piso: parâmetro sem requisito numérico expresso na NR-17, classifica pelo cálculo'))
            +' · campanha em '+(String(est).indexOf('inver')>=0?'inverno':'verão') });
      }
      // NC de conforto sem PI correspondente na varredura, ou sem parâmetro
      // identificável: mantém o comportamento anterior de forma degradada
      if(confNC&&!segmentos.some(s=>s.ncKey==='3_3'||s.ncKey==='3_4')&&((resp['3_3']||{}).v==='PI'||(resp['3_4']||{}).v==='PI')){
        const key=(resp['3_3']||{}).v==='PI'?'3_3':'3_4';
        const nro=Math.round(3*2*100)/100; const cls=pisoPC3(nro,true);
        const _vm=[conf.ruidoMedido?conf.ruidoMedido+' dB(A)'+(conf.ruidoRef?(' (ref. '+conf.ruidoRef+')'):''):'',
                   conf.tempAr?conf.tempAr+' °C':''].filter(Boolean).join(' · ')||null;
        segmentos.push({ id:'nc', tipo:'nc', medicao:true, ncKey:key, segKey:'nc:'+key, eixo:3,
          seg:'Item 3.'+(key==='3_3'?'4':'5'), metodo:'Regime ambiental (parâmetro a identificar no laudo)',
          tarefa:'—', escore:_vm, valorMedido:_vm, ie:null, fec:null, fecOpts:[], fecJust:'',
          p:3, s:2, nro, pc:cls.pc, pisoAplicado:cls.piso,
          veredito:(conf.global||conf.veredito||'Conforto fora da referência')+(_vm?(' ('+_vm+')'):'')+' — P 3 provisório (Quadro 10 exige o desvio numérico): revisar o laudo' });
      }
    })();

    // ---------- passe de remissão pós-ambiental (ordem de montagem) ----------
    // O laço normativo roda ANTES do bloco ambiental; se o ruído da 3.4 só
    // ganhou segmento agora, as linhas 3.9/3.10 que nasceram como 5.8 são
    // convertidas em remissão ("Graduado no item 3.4") — mesma fonte física,
    // dupla contagem vedada (MM-001, cap. 9 "a").
    if(segmentos.some(s=>s.ncKey==='3_3')){
      for(let gi=segmentos.length-1;gi>=0;gi--){
        const sg=segmentos[gi];
        if(sg.tipo!=='nc'||REMISSAO_RUIDO.indexOf(sg.ncKey)<0) continue;
        if(remetidos.some(x=>x.key===sg.ncKey)){ segmentos.splice(gi,1); continue; }
        const it3=(EIXOS.find(e=>String(e.n)==='3')||{itens:[]}).itens[+sg.ncKey.split('_')[1]]||{};
        remetidos.push({key:sg.ncKey, item:(it3.d||sg.ncKey.replace('_','.')), ref:(it3.r||''), alvo:'3.4',
          txt:'Graduado no item 3.4 — mesma fonte física do ruído de fundo já caracterizada por medição; a linha registra o perigo identificado com remissão (regime da seção 4.3).'});
        segmentos.splice(gi,1);
      }
      // pendências 5.8 dessas linhas deixam de existir
      for(let ii=inconsistencias.length-1;ii>=0;ii--){
        if(/Item 3\.(8|9):/.test(inconsistencias[ii].txt)) inconsistencias.splice(ii,1);
      }
    }

    // ---------- GUARD-RAIL final (MM-001 Rev01) ----------
    // A Regra PN foi revogada: NENHUM segmento nasce com P=5,00 automático.
    // Auditoria pós-montagem:
    // 1) regime coerente: NC por medição só em regime de desempenho; NC
    //    descritiva só em regime normativo/dupla — fora disso, expurga;
    // 2) P=5,00 em linha descritiva (5.8) exige justificativa do enquadramento
    //    (Quadro 1, grau Muito Alta) — sem ela, o motor acusa pendência.
    for(let gi=segmentos.length-1;gi>=0;gi--){
      const sg=segmentos[gi];
      if(sg.tipo!=='nc') continue;
      const par=(sg.ncKey||'').split('_');
      const reg=regimeItem(par[0],+par[1]);
      const ok = sg.medicao ? (reg==='desempenho') : (reg==='normativo'||reg==='dupla');
      if(!ok){
        inconsistencias.push({eixo:+par[0], txt:'Bloqueado pelo classificador de regime (4.8): o item '+sg.ncKey.replace('_','.')+' não pertence ao regime '+(sg.medicao?'de desempenho':'normativo')+' ('+reg+'). O lançamento foi retirado do cálculo.'});
        segmentos.splice(gi,1);
        continue;
      }
      if(!sg.medicao && sg.p>=5 && !(sg.pnJust||'').trim()){
        inconsistencias.push({eixo:+par[0], txt:'Item '+sg.ncKey.replace('_','.')+': P 5,00 no enquadramento descritivo (5.8) exige justificativa expressa do grau Muito Alta (Quadro 1) — declare o fundamento na ficha do inventário.'});
      }
      if(!sg.medicao && sg.pnPend){
        inconsistencias.push({eixo:+par[0], txt:'Item '+sg.ncKey.replace('_','.')+': enquadramento descritivo (5.8) ainda no padrão P 3,00 — confirme ou ajuste o grau do Quadro 1 e justifique na ficha antes de emitir.'});
      }
    }

    function eixoInfo(n){
      const segs=segmentos.filter(s=>s.eixo===n);
      const temFam=eixoTemFam(n);
      // situação REAL dos itens de checklist deste eixo (g.resp), não presumida
      let piItens=0, respondidos=0, totItens=0, piPsico=0, piMed=0, piFora=0, piIeq=0, piIeqPend=0;
      const E=EIXOS.find(x=>String(x.n)===String(n));
      if(E&&E.tipo!=='triagem'&&E.itens){
        totItens=E.itens.length;
        E.itens.forEach((it,i)=>{ const s=resp[n+'_'+i];
          if(s&&s.v){ respondidos++;
            if(s.v==='PI'){ piItens++;
              const rg=regimeItem(n,i);
              if(rg==='psicossocial') piPsico++;
              else if(rg==='fora_escopo') piFora++;
              else if(rg==='desempenho') piMed++;
              else if(rg==='ieq'){ piIeq++;
                const c=(inv.campos||{})['ieq:'+n+'_'+i]||{};
                if(!(c.ie>=1&&c.ie<=5)) piIeqPend++;
              }
            } } });
      }
      const naMarcado=!!(g.eixoNA&&g.eixoNA[n]);
      const cont={piItens,piPsico,piMed,piFora,piIeq,piIeqPend};
      if(naMarcado) return { n, status:'N/A', pc:null, nro:null, temFam:false, segs:[], na:true, piItens:0, piPsico:0, piMed:0, piFora:0, piIeq:0, piIeqPend:0,
                             inconsistente:inconsistencias.some(x=>String(x.eixo)===String(n)) };
      if(segs.length){
        segs.sort((a,b)=>b.nro-a.nro);
        return Object.assign({ n, status:segs[0].pc, pc:segs[0].pc, nro:segs[0].nro, temFam, segs },cont);
      }
      // Eixo psicossocial/organizacional: PI = pendência de COPSOQ, não "PI de método"
      if(piPsico>0&&piPsico===piItens&&!temFam) return Object.assign({ n, status:'PSICO', pc:null, nro:null, temFam, segs:[] },cont);
      // Só remessas fora de escopo: eixo não fica "contaminado" como PI
      if(piFora>0&&piFora===piItens&&!temFam) return Object.assign({ n, status:'FORA', pc:null, nro:null, temFam, segs:[] },cont);
      if(temFam||piItens>0) return Object.assign({ n, status:'PI', pc:null, nro:null, temFam, segs:[] },cont);
      if(totItens>0&&respondidos===0) return Object.assign({ n, status:'PEND', pc:null, nro:null, temFam, segs:[] },cont);
      return Object.assign({ n, status:'OK', pc:null, nro:null, temFam, segs:[] },cont);
    }
    const eixos=[1,2,3,4,5,6].map(eixoInfo);

    // pior global (para AET)
    const piorSeg=segmentos.length?segmentos[0]:null;
    const piorNRO=piorSeg?piorSeg.nro:null, piorPC=piorSeg?piorSeg.pc:'';

    // --- campos editáveis com padrão fixo por regra (fonte/danos/medidas) ---
    const FONTE_PAD={1:'Posto de trabalho',2:'Equipamento/ferramenta',3:'Ambiente do posto',4:'Gestão/ritmo/metas',5:'Tarefa de esforço/postura',6:'Organização e relações'};
    /* ---------- POSSÍVEIS DANOS — campo-dono: Quadro 9 e Quadro 5 da AEP ----------
       OS 17/07/2026: em documento oficial sai SOMENTE o que a norma pede —
       danos plausíveis (CID, LDRT Portaria GM/MS nº 5.674/2024), SEM estrutura
       de trinca numerada. O dano é direcionado AUTOMATICAMENTE pela combinação
       segmento corporal × natureza da exposição (Quadro 9) ou pela dimensão
       psicossocial (Quadro 5). Rastreabilidade epidemiológica da gradação —
       não é diagnóstico nem nexo individual. Padrão editável pelo RT. */
    const DANOS_Q9={
      coluna_carga:    'Outros transtornos de discos intervertebrais — hérnia de disco lombar (M51/M51.1); Espondilose (M47); Lumbago com ciática (M54.4)',      // toracolombar · carga/vibração (S5)
      coluna_postural: 'Outras dorsopatias (M53); Dor lombar baixa — lombalgia (M54.5)',                                                                        // toracolombar · exclusivamente postural (S4)
      cervical_postural:'Transtornos dos discos cervicais (M50); Outras dorsopatias (M53); Cervicalgia (M54.2)',                                                // cervical · postural mantida/repetida (S4)
      coluna_leve:     'Dor lombar baixa — lombalgia (M54.5); Dorsalgia não especificada (M54.9)',                                                              // postural leve (S3)
      mmss:            'Sinovite e tenossinovite (M65); Transtornos dos tecidos moles por uso excessivo (M70); Lesões do ombro (M75); Outras entesopatias (M77); Mononeuropatias dos membros superiores — inclui síndrome do túnel do carpo (G56/G56.0)', // força/repetitividade (S4)
      mmss_leve:       'Outras entesopatias (M77); Dorsalgia não especificada (M54.9)',                                                                          // postural leve (S3)
      mmii:            'Gonartrose — artrose do joelho (M17); Transtornos dos tecidos moles por uso excessivo (M70); Entesopatias dos membros inferiores (M76); Outras entesopatias (M77)', // agachamento/sobrecarga (S4)
      mmii_leve:       'Transtornos dos tecidos moles por uso excessivo (M70); Outros transtornos dos tecidos moles (M79)',
      conforto_visual: 'Distúrbios visuais subjetivos — fadiga visual (H53.1); Esgotamento (Z73.0)',                                                             // sem segmento · conforto (S1–2)
      conforto_amb:    'Esgotamento — desconforto sem limitação funcional (Z73.0)',
      org:             'Esgotamento (Z73.0); Outros transtornos ansiosos (F41); Reações ao estresse grave e transtornos de adaptação (F43)',                     // Quadro 5 · organizacional S3
      org_cog:         'Esgotamento (Z73.0); Episódios depressivos (F32); Outros transtornos ansiosos (F41); Reações ao estresse grave e transtornos de adaptação (F43)', // Quadro 5 · exigências cognitivas S4
      nc_generico:     'conforme o agravo verificado (Quadro 2)'
    };
    // método → chave do Quadro 9 (quando o método não traz Q9 próprio)
    const DANOS_METODO={
      niosh:'coluna_carga', kimlhc:'coluna_carga', lifft:'coluna_carga', kimpp:'coluna_carga',
      reba:'coluna_postural', owas:'coluna_postural',                 // refinado pelo Q9 coletado
      rula:'mmss', shoulder:'mmss', ocra:'mmss', duet:'mmss', strain:'mmss',
      rosa:'cervical_postural'
    };
    // segmento dominante coletado (Quadro 9 do REBA/OWAS) → danos da linha certa
    function danosPorSegmento(sg){
      const dom=(sg.seg||'').toLowerCase();
      if(/tronco|coluna|lombar/.test(dom)) return (sg.s===5)?DANOS_Q9.coluna_carga:DANOS_Q9.coluna_postural;
      if(/mmss|superior|ombro|punho|m[aã]o/.test(dom)) return DANOS_Q9.mmss;
      if(/mmii|inferior|joelho|perna/.test(dom)) return DANOS_Q9.mmii;
      return DANOS_Q9[DANOS_METODO[sg.id]]||'';
    }
    if(!inv.campos) inv.campos={};
    // migração: campos digitados quando rosa/nasatlx moravam nos eixos antigos
    [['seg:5:posto','seg:1:posto'],['seg:6:mental','seg:4:mental']].forEach(([de,para])=>{
      if(inv.campos[de]&&!inv.campos[para]){ inv.campos[para]=inv.campos[de]; delete inv.campos[de]; }
    });
    function campos(chave, eixoN, danosPad, fontePad){
      const c=inv.campos[chave]||{};
      return {
        chave,
        fonte: c.fonte!=null ? c.fonte : (fontePad||FONTE_PAD[eixoN]||''),
        danos: c.danos!=null ? c.danos : (danosPad||''),
        danosPad: danosPad||'',
        danosEditado: c.danos!=null && c.danos!==(danosPad||''),
        medidas: c.medidas!=null ? c.medidas : ''   /* ITEM 9 OS: sem default — declaração é do RT */
      };
    }
    // anexa campos a cada segmento e complementar (trinca padrão por método)
    segmentos.forEach(sg=>{
      let pad;
      if(sg.tipo==='nc'){
        if(sg.medicao) pad=(sg.ncKey==='3_2')?DANOS_Q9.conforto_visual:DANOS_Q9.conforto_amb;   // Quadro 9 · sem segmento/conforto
        else if(sg.eixo===1) pad=(sg.s===5)?DANOS_Q9.coluna_carga:DANOS_Q9.coluna_postural;      // coluna, pela S vigente
        else if(sg.eixo===2) pad=DANOS_Q9.mmss;
        else if(sg.eixo===4) pad=DANOS_Q9.org;                                                    // Quadro 5
        else pad=DANOS_Q9.nc_generico;
      }
      else if(sg.tipo==='ieq') pad=(sg.ieqKey==='4_9')?DANOS_Q9.org_cog:DANOS_Q9.org;             // Quadro 5 por dimensão
      else pad=danosPorSegmento(sg);                                                              // Quadro 9 por segmento
      sg.cp=campos((sg.tipo==='nc'?'nc:'+sg.ncKey:'seg:'+sg.eixo+':'+sg.segKey), sg.eixo, pad, sg.fonteAgregada||null);
    });
    complementares.forEach(sg=>{ sg.cp=campos('cmp:'+sg.eixo+':'+sg.segKey+':'+sg.id, sg.eixo, danosPorSegmento(sg)); });

    // ---------- 1.13 · fonte geradora agregada (padrão AEP) ----------
    // A linha concentradora recebe como fonte a soma dos descumprimentos
    // registrados nas linhas remetidas e nos PIs de mobiliário/equipamento,
    // exatamente como a AEP-002: "superfície fixa; encosto sem apoio lombar;
    // ausência de apoio para os pés".
    (function(){
      const conc=segmentos.filter(s=>s.linha==='1_12');
      if(!conc.length) return;
      const partes=[];
      remetidos.filter(r=>r.alvo==='1.13').forEach(r=>{
        const obs=((resp[r.key]||{}).obs||'').trim();
        if(obs) partes.push(obs);
      });
      if(partes.length){
        const fonteAgg=partes.join('; ');
        conc.forEach(sg=>{
          if(!inv.campos) inv.campos={};
          const chave=(sg.tipo==='nc'?'nc:'+sg.ncKey:'seg:'+sg.eixo+':'+sg.segKey);
          const c=inv.campos[chave]||{};
          if(c.fonte==null) sg.fonteAgregada=fonteAgg;   // default; o RT pode sobrescrever
        });
      }
    })();

    // --- coerência da varredura: contradições de nível ERRO impedem emissão ---
    try{
      verificarCoerencia(g).forEach(a=>{
        if(a.nivel!=='erro') return;
        const ex=parseInt(((a.chaves||[])[0]||'').split('_')[0])||0;
        inconsistencias.push({eixo:ex, txt:a.txt});
      });
    }catch(e){}

    // --- NC-06 · efetivo somado das funções ---
    const funcoes=inv.funcoes||[];
    const totalH=funcoes.reduce((a,x)=>a+(parseInt(x.h)||0),0);
    const totalM=funcoes.reduce((a,x)=>a+(parseInt(x.m)||0),0);

    return {
      ghe:g.nome||'', setor:f.setor.nome||'',
      totalH, totalM, efetivo:totalH+totalM,
      inv, segmentos, complementares, remetidos, piorSeg, piorNRO, piorPC, eixos, respostas:resp, eixoNA:(g.eixoNA||{}), eixoNAJust:(g.eixoNAJust||{}), eixo6:(g.eixo6||null), inconsistencias,
      metodos:bruto, brand:brand(), empresa:(proj().empresa||''), resp:(proj().resp||''),
      FONTE_PAD
    };
  }


  /* ================= AJUDA POR ITEM (ⓘ da varredura) =================
     Texto curto por chave: o que o dispositivo pede · como verificar em
     campo · quando é NC. Fonte: NR-17 (Portaria MTP 423/2021) e o
     Formulário de Varredura de Campo VOASEG. */
  const INFO={
    'T5':'TRIAGEM F · D · Fo — três portas de entrada da família biomecânica: F = FREQUÊNCIA (a ação se repete com cadência relevante?), D = DURAÇÃO (a exposição ocupa parcela significativa da jornada?), Fo = FORÇA (há esforço, peso ou preensão relevante?). Qualquer porta marcada dispara o método da família e alimenta as linhas da Dimensão 5. Família inexistente → as linhas correspondentes do 17.5 saem N/A com a justificativa-modelo; existente sem atingir limiar → linhas Conforme com método "Triagem F·D·Fo" (registre o porquê).',
    'T5_0':'Levantar, transportar ou despejar cargas → alimenta as linhas 5.1 a 5.4 e 5.6. Observar: peso, frequência, alturas de pega e depósito, distância, torção. Métodos: NIOSH e/ou KIM-LHC (concentram na linha 5.1).',
    'T5_1':'Empurrar ou puxar (carrinho, paleteira) → alimenta a linha 5.5. Observar: peso movido, distância, piso, rodízios, rampas. Método: KIM-PP (concentra na linha 5.5).',
    'T5_2':'Movimentos repetitivos de MMSS: ciclo < 30 s ou mesma ação > 50% do ciclo. Digitação com predomínio cognitivo: EXCLUIR pela ISO 11228-3 e registrar (o posto informatizado segue por ROSA). Métodos: OCRA/Strain (concentram na linha 1.13). Família marcada CARACTERIZA o caput do 17.4.3 (abre as linhas 4.5, 4.11, 4.12 e 4.19).',
    'T5_3':'Posturas mantidas ou forçadas: sustentação > 4 s repetida ou ângulo extremo nos picos. Fotografe o PICO. Métodos: REBA/RULA (concentram na linha 1.13).',
    'T5_4':'Postura variável ao longo do turno, sem padrão único. Método: OWAS com REBA nos picos (concentram na linha 1.13).',
    'T5_5':'Posto informatizado: dispara automaticamente para TODO posto com computador. Método: ROSA (concentra na linha 1.13).',
    '1_0':'17.6.1 — o CONJUNTO do mobiliário deve ter regulagens adaptáveis à antropometria do grupo. Testar cada regulagem com a mão; regulagem travada, quebrada ou inacessível equivale a AUSENTE (o estado de conservação responde por esta linha).',
    '1_1':'17.6.2 — tarefa que PODE alternar sentado/em pé: o posto deve favorecer a alternância. NC: postura única imposta em tarefa que comportaria alternar.',
    '1_2':'17.6.3 "b" — altura e características da superfície compatíveis com a atividade, a distância olhos–campo e a altura do assento. Medir com trena; cotovelo a 90° na altura de uso.',
    '1_3':'17.6.3 "c" — área de trabalho DENTRO da zona de alcance manual e de fácil visualização. Sem sair da cadeira, braço em semiflexão: o habitual está ao alcance?',
    '1_4':'17.6.3 "d" — sentado: espaço para pernas e pés sob o plano (olhar gaveteiro, CPU, travessas). Pressupõe trabalho sentado.',
    '1_5':'17.6.3 "e" — em pé: espaço para os pés na base do plano (recuo). Sem recuo, o tronco compensa em flexão. Pressupõe trabalho em pé.',
    '1_6':'17.6.3.1 — zona de alcance MÁXIMO só para ações eventuais (ou não eventuais conforme AET). Rotina no alcance máximo = NC.',
    '1_7':'17.6.4 c/c 17.6.3 "d" — planta dos pés COMPLETAMENTE apoiada: no piso após ajuste do assento pela altura do cotovelo, ou apoio adaptado ao comprimento da perna. Pressupõe trabalho sentado.',
    '1_8':'17.6.6 "e" — encosto com forma adaptada ao corpo para proteção da região lombar. Pressupõe assento no posto. Encosto reto/sem conformação = PI (compõe a fonte da linha 1.13).',
    '1_9':'17.6.7 e 17.6.7.1 — atividades em pé: assentos COM ENCOSTO para descanso nas pausas (dispensados dos requisitos do 17.6.6). Pressupõe trabalho em pé.',
    '1_10':'17.6.1 aplicado ao POSTO SECUNDÁRIO (balcão, bancada de apoio): mesma exigência de adequação, segundo aspecto avaliado. N/A quando não existe posto secundário.',
    '1_11':'17.6.5 c/c 17.6.3 — pedais e comandos de pé: posicionamento e dimensões de fácil alcance. N/A quando não há acionamento com os pés.',
    '1_12':'17.4.2 — LINHA CONCENTRADORA da gradação postural. Não se responde no checklist: ela RECEBE o resultado dos métodos aplicados ao posto (ROSA, RULA, REBA, OWAS, OCRA, Strain) com a cadeia completa IE × FeC × S. A fonte geradora agrega os descumprimentos das linhas remetidas (1.8, 1.9 etc.). É a linha que tipicamente indica ou afasta a AET.',
    '1_13':'17.6.3 "a" — características dimensionais do plano sem amplitudes articulares excessivas ou posturas nocivas. É a alínea "a" que faltava no índice antigo.',
    '1_14':'17.6.6 "a" — altura do assento ajustável à estatura e à função. Pressupõe assento.',
    '1_15':'17.6.6 "b" — sistemas de ajuste e manuseio acessíveis (alcançáveis sentado, operantes). Pressupõe assento.',
    '1_16':'17.6.6 "c" — pouca ou nenhuma conformação na base do assento. Pressupõe assento.',
    '1_17':'17.6.6 "d" — borda frontal arredondada. Pressupõe assento.',
    '2_0':'17.7.1 — trabalho com máquinas e equipamentos em consonância com a NR-12. N/A quando não há máquinas abrangidas.',
    '2_1':'17.7.3.1 — monitor com mobilidade para ajustar a tela à iluminação, proteção contra reflexos e corretos ângulos de visibilidade.',
    '2_2':'17.7.3 — equipamentos do posto informatizado ajustáveis às tarefas: teclado e mouse posicionáveis, com mobilidade na superfície.',
    '2_3':'17.7.3.2 — portátil em uso NÃO eventual: adaptação de teclado, mouse ou tela (suporte de elevação + periféricos). N/A quando o uso é eventual.',
    '2_4':'17.6.3 "b" aplicado aos EQUIPAMENTOS: compatibilidade da superfície de trabalho com os equipamentos que ela recebe (segundo aspecto do dispositivo).',
    '2_5':'17.7.4 — equipamento/ferramenta cujo peso possa comprometer a saúde: dispositivo de sustentação ou medida equivalente da AEP/AET.',
    '2_6':'17.7.5 "b" (compressão de palma/dedos em arestas e quinas) e 17.4.3 "e" c/c NR-09 (vibração mão-braço: a DOSE é da higiene; aqui as determinantes: preensão, postura, manutenção).',
    '2_7':'17.7.6 — seleção das ferramentas: tipo, formato e textura da empunhadura adequados à tarefa e ao uso com luvas.',
    '2_8':'17.4.3 "d" c/c ISO 11228-3 — acionamento repetitivo de alta frequência com cadência imposta → marcar a família de repetitivos na triagem (caracteriza o caput do 17.4.3). Predomínio cognitivo com movimentos residuais: excluir pela ISO 11228-3 e registrar; o posto segue por ROSA.',
    '2_9':'17.7.2.1 — painel de controle e comandos: acesso, manejo e visibilidade sem postura forçada. N/A quando não há painel/comando de processo.',
    '2_10':'17.7.2 — requisito dirigido aos FABRICANTES (projeto dos componentes de interação, c/c NR-12 12.9.2). Em posto sem máquina de processo: N/A com a justificativa-modelo.',
    '2_11':'17.7.5 "a" — facilidade de uso e manuseio das ferramentas. Pressupõe ferramentas manuais na atividade.',
    '3_0':'17.8.1 — iluminação apropriada à natureza da atividade (julgamento qualitativo; o número é da linha 3.3). PI aqui consolida na 3.3 (parâmetro único).',
    '3_1':'17.8.2 — sem ofuscamento, reflexos, sombras ou contrastes excessivos. PI consolida na 3.3 (parâmetro único).',
    '3_2':'17.8.3 c/c NHO 11 — iluminância pelos mínimos do Quadro 1 e procedimento da NHO 11. Linha de MEDIÇÃO: o Quadro 10 grada P pela razão medido÷referência.',
    '3_3':'17.8.4.1.1 — ruído de fundo pela norma técnica da finalidade de uso (NBR 10152:2017 + 5 dB de tolerância). Linha de MEDIÇÃO: Quadro 10 pelo excedente. É CONFORTO; dose de ruído pertence ao PGR.',
    '3_4':'17.8.4.2 e RE 09/2003 — climatizado: 18–25 °C; UR 40–65% (verão) · 35–65% (inverno); velocidade ≤ 0,25 m/s a 1,5 m com fio quente. Linha de MEDIÇÃO: Quadro 10 pelo desvio de temperatura; umidade/velocidade pela seção 5.8.',
    '3_5':'NR-01 c/c NR-09/NR-15 — agentes físicos como risco à SAÚDE: REMESSA fixa ao PGR, por partição de escopo. Sem gradação nesta AEP.',
    '3_6':'17.8.4.2.1 — ausência de corrente de ar DIRETA sobre o trabalhador (minimização). Distinto do parâmetro numérico de velocidade (linha 3.5).',
    '3_7':'17.8.4 — nas atividades com solicitação intelectual e atenção constantes, medidas de conforto acústico e térmico. Quando o ruído da 3.4 estiver graduado por medição, esta linha REMETE ("Graduado no item 3.4").',
    '3_8':'17.8.4.1 — medidas de controle do ruído no ambiente. Mesma fonte física da 3.4: com a 3.4 graduada, esta linha remete a ela.',
    '3_9':'17.8.4.1.2 — subsidiário de 65 dB(A) SÓ na ausência de norma técnica oficial. Existindo a NBR 10152:2017, a linha é N/A com a justificativa-modelo.',
    '3_10':'17.8.5 — normativa específica de conforto com ressalva. Inexistindo, N/A com a justificativa-modelo.',
    '4_0':'17.4.1 "a" — normas de produção: registrar meta e produção real. Fator graduável (IEq). N/A quando não há meta quantitativa aferida.',
    '4_1':'17.4.1 "b" c/c 17.4.3 "a" — modo operatório sem posturas extremas ou nocivas.',
    '4_2':'17.4.1 "c"/"d" — tempo-padrão prescrito ou cadência heterodeterminada por meio técnico? O texto-modelo Conforme já remete a exigência real de tempo/ritmo às linhas 4.6, 4.8 e 4.9.',
    '4_3':'17.4.1 "e" c/c 17.4.3.1 "b" — conteúdo das tarefas e meios técnicos; variação entre tarefas.',
    '4_4':'17.4.3.1 "a" — pausas computadas como trabalho efetivo. ÁRVORE: só incide com o caput do 17.4.3 caracterizado; sem ele, N/A com remissão (as pausas viram circunstância da linha 1.13 e medida no plano).',
    '4_5':'17.4.1 "c" — tempo disponível compatível, sem pressão temporal. Fator graduável (IEq).',
    '4_6':'17.4.1 — percepções sobre a relação de trabalho: REMESSA fixa à AEP de Fatores de Risco Psicossociais (COPSOQ II).',
    '4_7':'17.4.1 "d" — ritmo autorregulado, pautado pela demanda. Constatação de campo (IEq quando houver sobrecarga).',
    '4_8':'17.4.1 "d" — margem de manobra temporal: o trabalhador gerencia a ordem e o momento das tarefas. Segundo aspecto do mesmo dispositivo.',
    '4_9':'17.4.1 "f" · 17.4.3 "f" — exigência cognitiva compatível; atenção contínua não imposta de forma contínua e repetitiva.',
    '4_10':'17.4.3.1 — 2 ou mais medidas para exposição repetitiva. ÁRVORE do 17.4.3.',
    '4_11':'17.4.3.2 — pausas fora do posto e sem compensação de cadência. ÁRVORE do 17.4.3.',
    '4_12':'17.4.3.3 c/c NR-24 24.9.8 — saída para necessidades fisiológicas A QUALQUER MOMENTO. Comando AUTÔNOMO: vale mesmo sem o caput.',
    '4_13':'17.4.4 — avaliação de desempenho para remuneração considera repercussões sobre a saúde. N/A quando não existe o sistema.',
    '4_14':'17.4.7 "a"–"d" — superiores orientados (atribuições, diálogo, equipe, respeito). Até 10 empregados: dispensa (17.4.7.1). Registro é meio de prova.',
    '4_15':'17.4.6 — espaços de trabalho e circulação suficientes para livre movimentação. Requisito objetivo, constatável.',
    '4_16':'17.4.3 "b" — movimentos bruscos de impacto dos MEMBROS SUPERIORES (marteladas, arranques). PI aqui caracteriza o caput do 17.4.3.',
    '4_17':'17.4.3 "c" — uso excessivo de força muscular. PI aqui caracteriza o caput do 17.4.3.',
    '4_18':'17.4.3.1.1 — impossíveis as alternativas "c"/"d": pausas e alternância OBRIGATÓRIAS. ÁRVORE do 17.4.3.',
    '4_19':'17.4.5 — concepção do posto considera fatores organizacionais/ambientais e facilita a alternância postural.',
    '5_0':'17.5.1 — transporte manual sem peso que comprometa saúde/segurança. Linha CONCENTRADORA de NIOSH, KIM-LHC e LiFFT quando a família dispara; sem disparo, Conforme com método "Triagem F·D·Fo" (manuseio eventual de baixa massa) ou N/A (ausência de manuseio).',
    '5_1':'17.5.1.1 — carga reduzida para trabalhadora mulher e menor. Verificar o efetivo do GHE (H/M).',
    '5_2':'17.5.2 — levantamento NÃO eventual: pega/depósito organizados, cargas próximas ao corpo. Manuseio EVENTUAL → N/A com a justificativa-modelo.',
    '5_3':'17.5.2.1 — VEDADO alcance horizontal de pega > 60 cm no levantamento não eventual. MEDIR COM TRENA. Eventual → N/A.',
    '5_4':'17.5.3 — impulsão/tração: carga, frequência, pega e distância. Linha CONCENTRADORA de KIM-PP quando a família dispara.',
    '5_5':'17.5.4 (medidas "a" a "e", incluindo alternância/pausas ≤ 2 h) e 17.5.5 (orientação). Só para transporte NÃO eventual.',
    '5_6':'17.5.6 — o capítulo 17.5 NÃO se aplica a movimentação de PESSOAS. Havendo movimentação de pessoas, avaliar por método próprio; não havendo, N/A com a justificativa-modelo.',
    '6_0':'Instrumento psicossocial (COPSOQ II): P75 do grupo → IE; S por dimensão (Quadro 5). Mínimo 3 respondentes (LGPD).',
    '6_1':'N < 3: agrupamento interfuncional OU abordagem qualitativa (IEq) registrada.',
    '6_2':'Lei 14.457/2022 — canal de denúncia verificado; resposta bruta ≥ 2 em Comportamentos Ofensivos aciona o canal imediatamente.',
    '6_3':'17.3.8 c/c LGPD — trabalhadores ouvidos; verbalizações fiéis e anônimas. Registro da AEP: 17.3.1.2.1.'
  };
  function infoItem(chave){ return INFO[chave]||''; }

  /* ================= MOTOR DE COERÊNCIA (amarração item a item) =================
     Elimina as contradições internas da varredura: item que pressupõe uma
     condição material não pode estar avaliado enquanto o irmão que pressupõe
     a MESMA condição está em N/A; PI que constitui determinante postural não
     convive com a família do eixo 5 desmarcada; subitem cujo caput não incide
     não pode estar avaliado (árvore normativa, MM-001 seção 4.4).
     Três tipos de regra, todos declarativos:
       pressuposto → grupo de chaves que compartilham o mesmo pressuposto
                     material: misturar N/A com avaliado é ERRO;
       gatilho     → PI nas chaves "se" exige ao menos uma família "entao"
                     marcada na triagem (ou condição alternativa) — AVISO;
       arvore      → caput caracterizado decide o status dos subitens
                     dependentes, nos dois sentidos — ERRO.                  */
  const COERENCIA=[
    { tipo:'pressuposto', nome:'Trabalho na postura sentada',
      chaves:['1_4','1_7'],
      rotulos:{'1_4':'1.5 (espaço p/ pernas · 17.6.3 "d")','1_7':'1.8 (apoio plantar · 17.6.4)'} },
    { tipo:'pressuposto', nome:'Existência de assento no posto',
      chaves:['1_8','1_14','1_15','1_16','1_17'],
      rotulos:{'1_8':'1.9 (encosto lombar · 17.6.6 "e")','1_14':'1.15 (altura ajustável · "a")','1_15':'1.16 (ajustes acessíveis · "b")','1_16':'1.17 (conformação da base · "c")','1_17':'1.18 (borda arredondada · "d")'} },
    { tipo:'pressuposto', nome:'Trabalho na postura em pé',
      chaves:['1_5','1_9'],
      rotulos:{'1_5':'1.6 (espaço p/ os pés · 17.6.3 "e")','1_9':'1.10 (assentos de descanso · 17.6.7)'} },
    { tipo:'pressuposto', nome:'Posto informatizado',
      chaves:['2_1','2_2'],
      rotulos:{'2_1':'2.2 (monitor · 17.7.3.1)','2_2':'2.3 (equipamentos ajustáveis · 17.7.3)'} },
    { tipo:'pressuposto', nome:'Ferramentas manuais na atividade',
      chaves:['2_6','2_7','2_11'],
      rotulos:{'2_6':'2.7 (arestas/vibração · 17.7.5 "b")','2_7':'2.8 (empunhadura · 17.7.6)','2_11':'2.12 (facilidade de uso · 17.7.5 "a")'} },
    { tipo:'gatilho', nome:'Determinante postural sem família na triagem',
      se:['1_1','1_2','1_3','1_6','1_11','1_13'],
      rotulos:{'1_1':'1.2 (alternância · 17.6.2)','1_2':'1.3 (plano · 17.6.3 "b")','1_3':'1.4 (alcance · 17.6.3 "c")','1_6':'1.7 (alcance máximo · 17.6.3.1)','1_11':'1.12 (pedais · 17.6.5)','1_13':'1.14 (dimensional · 17.6.3 "a")'},
      familias:['T5_3','T5_4'], famRotulo:'posturas mantidas/forçadas ou postura variável',
      alternativaInfo:true },
    { tipo:'gatilho', nome:'Linha do 17.5 caracterizada sem família de cargas',
      se:['5_2','5_3','5_5'],
      rotulos:{'5_2':'5.3 (pega/depósito · 17.5.2)','5_3':'5.4 (alcance 60 cm · 17.5.2.1)','5_5':'5.6 (medidas do transporte · 17.5.4/17.5.5)'},
      familias:['T5_0','T5_1'], famRotulo:'levantar/transportar ou empurrar/puxar' },
    { tipo:'arvore', nome:'Árvore do 17.4.3 (exposições contínuas e repetitivas)',
      caput:(resp)=>{ const f=resp['T5_2']; return !!((f&&(f.F||f.D||f.Fo))||((resp['2_8']||{}).v==='PI')||((resp['4_16']||{}).v==='PI')||((resp['4_17']||{}).v==='PI')); },
      caputRotulo:'família de repetitivos na triagem, item 2.9 (acionamento repetitivo), 4.17 (movimentos bruscos) ou 4.18 (força excessiva)',
      subitens:['4_4','4_10','4_11','4_18'],
      rotulos:{'4_4':'4.5 (pausas · 17.4.3.1 "a")','4_10':'4.11 (2 medidas · 17.4.3.1)','4_11':'4.12 (pausas fora do posto · 17.4.3.2)','4_18':'4.19 (obrigatoriedade · 17.4.3.1.1)'},
      autonomos:['4_12'] }
  ];
  function verificarCoerencia(ghe){
    const resp=(ghe&&ghe.resp)||{}, out=[];
    const st=k=>{ const s=resp[k]; return s&&s.v?s.v:null; };
    const fam=k=>{ const s=resp[k]; return !!(s&&(s.F||s.D||s.Fo)); };
    const rot=(R,k)=>(R.rotulos&&R.rotulos[k])||k.replace('_','.');
    const postoInfo=['2_2','2_3','2_4'].some(k=>{const s=resp[k];return s&&s.v&&s.v!=='NA';});
    COERENCIA.forEach(R=>{
      if(R.tipo==='pressuposto'){
        const aval=R.chaves.filter(k=>st(k)&&st(k)!=='NA');
        const na  =R.chaves.filter(k=>st(k)==='NA');
        if(aval.length&&na.length){
          out.push({nivel:'erro', chaves:R.chaves.slice(),
            txt:'CONTRADIÇÃO ('+R.nome+'): '+aval.map(k=>rot(R,k)).join(' e ')+' avaliado(s), mas '
              +na.map(k=>rot(R,k)).join(' e ')+' em N/A. Os itens pressupõem a MESMA condição material: '
              +'ou a condição existe (todos avaliáveis) ou não existe (todos N/A com o mesmo fundamento).'});
        }
      }
      if(R.tipo==='gatilho'){
        const pis=R.se.filter(k=>st(k)==='PI');
        if(!pis.length) return;
        const temFam=R.familias.some(fam);
        const coberto=R.alternativaInfo&&postoInfo;   // ROSA automático cobre o determinante postural
        if(!temFam&&!coberto){
          out.push({nivel:'aviso', chaves:pis.concat(R.familias),
            txt:'AMARRAÇÃO ('+R.nome+'): há PI em '+pis.map(k=>rot(R,k)).join(', ')
              +' e nenhuma família correspondente marcada na triagem do eixo 5 ('+R.famRotulo+'). '
              +'PI de determinante sem família marcada deixa o risco sem método: marque a família (F·D·Fo) ou reveja o PI.'});
        }
      }
      if(R.tipo==='arvore'){
        const cap=R.caput(resp);
        const respondidos=R.subitens.filter(k=>st(k)&&st(k)!=='NA');
        const nas=R.subitens.filter(k=>st(k)==='NA');
        if(!cap&&respondidos.length){
          out.push({nivel:'erro', chaves:respondidos.slice(),
            txt:'ÁRVORE NORMATIVA (MM-001, seção 4.4): o caput do 17.4.3 NÃO está caracterizado ('+R.caputRotulo
              +' ausentes), mas '+respondidos.map(k=>rot(R,k)).join(', ')+' está(ão) avaliado(s). '
              +'Subitem só se avalia se o comando do caput incidir: marque N/A com remissão à não caracterização do caput. '
              +'Se a questão das pausas for determinante da sobrecarga postural, ela entra como circunstância da fonte geradora da linha do 17.4.2 e como medida no plano, não como linha autônoma.'});
        }
        if(cap&&nas.length){
          out.push({nivel:'erro', chaves:nas.slice(),
            txt:'ÁRVORE NORMATIVA (MM-001, seção 4.4): o caput do 17.4.3 ESTÁ caracterizado ('+R.caputRotulo
              +'), mas '+nas.map(k=>rot(R,k)).join(', ')+' está(ão) em N/A. Com o caput incidente, os subitens são avaliáveis: responda C, NC ou PI.'});
        }
      }
    });
    // triagem de cargas marcada sem as linhas do 17.5 respondidas (sentido inverso)
    if((fam('T5_0')||fam('T5_1'))){
      const r5=['5_0','5_1','5_2','5_3','5_4','5_5'];
      const todosNAouVazio=r5.every(k=>!st(k)||st(k)==='NA');
      if(todosNAouVazio) out.push({nivel:'aviso', chaves:r5,
        txt:'AMARRAÇÃO (manuseio de cargas): família de levantar/empurrar marcada na triagem, mas as linhas 5.1 a 5.6 do 17.5 estão sem resposta ou todas em N/A. Havendo manuseio, as linhas são avaliáveis: responda-as (a triagem é o método das linhas Conforme).'});
    }
    // pressuposto invertido nas linhas 5: nenhuma família de carga e linhas 5.3/5.4/5.6 avaliadas como aplicáveis
    if(!fam('T5_0')&&!fam('T5_1')){
      const aval=['5_2','5_3','5_5'].filter(k=>st(k)==='OK'||st(k)==='PI');
      if(aval.length) out.push({nivel:'aviso', chaves:aval,
        txt:'AMARRAÇÃO (manuseio de cargas): as linhas '+aval.map(k=>'5.'+(parseInt(k.split('_')[1])+1)).join(', ')+' foram avaliadas como aplicáveis, mas nenhuma família de cargas está marcada na triagem. Marque a família correspondente ou reveja o status (levantamento eventual → N/A com a justificativa-modelo).'});
    }
    return out;
  }

  window.EC={uid,esc,hoje,proj,salvar,arr,removerResultado,EIXOS,diasSemBackup,montarPontePGR,exportarPGR,comporAtividade,comporSetor,bibTarefas,bibSalvar,aprenderTarefas,buscarTarefas,validaProjeto,temSnapshotImport,desfazerImport,eixoAtivado,metodosDoGhe,sugestaoAET,novoSetor,novoGhe,findGhe,ctx,ctxId,setCtx,planoAcaoSugestao,metodoAtivo,verificarCoerencia,infoItem,INFO,
             salvarResultado,gatilhos,veredito,brand,salvarBrand,exportar,importar,
             aplicarContexto,faixaContexto,ofertaVinculo,toastOk,salvouEVoltar,
             montarInventario,classePC,SEV_METODO,SEG_METODO,PC_PAL,pcCor,
             regimeItem,FORA_ESCOPO_NOTA,GRUPO_ILUMINANCIA,GRUPO_ALCANCE};

  // Item 4 · corrige navegação: link "Voltar" retorna à ficha do GHE em contexto (não ao menu)
  // ferramenta aberta em contexto: pré-preenche o campo "tarefa/posto" com a
  // função do GHE — o vínculo setor/GHE já é automático (ctx); isto elimina a
  // redigitação do rótulo. O usuário pode alterar livremente.
  function preencherTarefaDoGhe(){
    const c=ctx(); if(!c) return;
    ['tarefa','posto','ambiente'].forEach(id=>{
      const el=document.getElementById(id);
      if(el&&'value' in el&&!el.value) el.value=c.ghe.nome||'';
    });
  }
  function ajustarVoltar(){
    const back=document.getElementById('ecBack'); if(!back) return;
    const id=ctxId();
    if(id){ back.setAttribute('href','varredura.html?ghe='+encodeURIComponent(id)); back.innerHTML='&#8249; Voltar ao GHE'; }
    else { back.setAttribute('href','index.html'); back.innerHTML='&#8249; Menu ErgoCampo'; }
  }
  if(document.readyState!=='loading') ajustarVoltar();
  else document.addEventListener('DOMContentLoaded', ajustarVoltar);

  /* ---------- ONLINE + OFFLINE (PWA) ----------
     O core roda em todas as páginas: registrar aqui garante o cache
     completo do app a partir de qualquer porta de entrada. Guardas:
     · file:// (abertura local sem servidor) → SW indisponível; o app
       segue funcionando normalmente, só sem o cache automático.
     · navegador sem suporte → segue online normalmente. */
  try{
    if('serviceWorker' in navigator && /^https?:$/.test(location.protocol)){
      navigator.serviceWorker.register('sw.js').then(reg=>{
        // BLINDAGEM (auditoria): fim da atualização silenciosa — quando uma
        // versão nova é instalada, o RT vê o aviso e decide recarregar.
        function avisaNova(w){
          if(!w) return;
          w.addEventListener('statechange',()=>{
            if(w.state==='installed' && navigator.serviceWorker.controller){
              const d=document.createElement('div');
              d.id='ecNovaVersao';
              d.style.cssText='position:fixed;left:12px;right:12px;bottom:12px;z-index:9999;background:#1F3864;color:#fff;padding:12px 14px;border-radius:10px;font:14px/1.4 system-ui;display:flex;gap:10px;align-items:center;box-shadow:0 6px 24px rgba(0,0,0,.25)';
              d.innerHTML='<span style="flex:1">🔄 <b>Nova versão do ErgoCampo disponível.</b> Recarregue para atualizar (seus dados não são afetados).</span>';
              const b=document.createElement('button');
              b.textContent='Recarregar agora';
              b.style.cssText='background:#7F6000;color:#fff;border:0;padding:8px 14px;border-radius:8px;font-weight:700;cursor:pointer';
              b.onclick=()=>{ try{ w.postMessage('SKIP_WAITING'); }catch(e){} };
              d.appendChild(b); document.body.appendChild(d);
              navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload());
            }
          });
        }
        if(reg.waiting) avisaNova(reg.waiting);
        reg.addEventListener('updatefound',()=>avisaNova(reg.installing));
      }).catch(()=>{});
    }
  }catch(e){}
})();
