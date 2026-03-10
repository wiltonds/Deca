import { useState, useRef, useEffect } from "react";

// ─── CONFIG ────────────────────────────────────────────────────────────────
const CONFIG = {
  coachSenha: "deca2025",
  coachNome: "Wilton",
  coachEmail: "seu@email.com", // ← troque para seu email real
  calendly: {
    avulsa:  "https://wa.me/13852522074?text=Oi%20Wilton,%20quero%20a%20Sessao%20Avulsa%20da%20DECA.",
    pacote4: "https://wa.me/13852522074?text=Oi%20Wilton,%20quero%20o%20Pacote%20Foco%20da%20DECA.",
    pacote8: "https://wa.me/13852522074?text=Oi%20Wilton,%20quero%20o%20Plano%20Transformacao%20da%20DECA."
  }
};

// ─── VALIDAÇÕES ────────────────────────────────────────────────────────────
const VALID_REGIONS = [
  "AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB",
  "PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO",
  "AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA","KS",
  "KY","LA","ME","MD","MI","MN","MO","NE","NV","NH","NJ","NM","NY","NC","ND",
  "OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY"
];

const isValidName  = (n) => /^[A-Za-zÀ-ÖØ-öø-ÿ\s]{2,}$/.test(n.trim());
const isValidEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
const isValidPhone = (p) => { const d = p.replace(/\D/g,""); return d.length>=10&&d.length<=15; };
const isValidCity  = (c) => c.trim().length >= 2;
const isValidRegion= (u) => VALID_REGIONS.includes(u.trim().toUpperCase());
const isValidAge   = (a) => { const n=Number(a); return Number.isInteger(n)&&n>=14&&n<=100; };

const formatPhone = (v) => {
  const d = v.replace(/\D/g,"").slice(0,15);
  if (d.length<=11) {
    return d.replace(/(\d{0,2})(\d{0,5})(\d{0,4})/,(_,a,b,c)=>{
      let o=""; if(a) o+=`(${a}`; if(a.length===2) o+=") "; if(b) o+=b; if(c) o+=`-${c}`; return o;
    });
  }
  return `+${d}`;
};

// ─── STORAGE ───────────────────────────────────────────────────────────────
async function saveLead(data) {
  try { await window.storage.set("deca_lead_"+data.id, JSON.stringify(data), true); } catch {}
}
async function getLeads() {
  try {
    const keys = await window.storage.list("deca_lead_", true);
    const leads = [];
    for (const key of keys?.keys||[]) {
      try { const r = await window.storage.get(key,true); if(r?.value) leads.push(JSON.parse(r.value)); } catch {}
    }
    return leads.sort((a,b)=>(b.ts||0)-(a.ts||0));
  } catch { return []; }
}

// ─── ENVIAR EMAIL VIA RESEND ───────────────────────────────────────────────
async function sendLeadEmail(user, cog) {
  try {
    await fetch("/api/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user, cog })
    });
  } catch {}
}

// ─── PARSE RESPOSTA DA IA ──────────────────────────────────────────────────
function parseAssistantResponse(raw) {
  if (!raw || typeof raw !== "string") return { cleanText: "Entendi. Vamos por partes.", isHandoff: false, profile: null };
  let text = raw;
  let profile = null;
  const isHandoff = text.includes("[HANDOFF_READY]");
  const profileMatch = text.match(/\[PROFILE:([\s\S]*?)\]/);
  if (profileMatch) { try { profile = JSON.parse(profileMatch[1]); } catch {} }
  text = text.replace(/\[PROFILE:.*?\]/gs,"").replace(/\[HANDOFF_READY\]/g,"").replace(/\n{3,}/g,"\n\n").trim();
  if (!text) text = "Entendi. Vamos por partes.";
  return { cleanText: text, isHandoff, profile };
}

// ─── SYSTEM PROMPT CIENTÍFICO ──────────────────────────────────────────────
const SYSTEM = (u) => `Você é a DECA — assistente de desenvolvimento de carreira com base científica rigorosa.
Tom: amiga inteligente e honesta. Direta, acolhedora, sem jargão coach americano. Fale como gente.
NUNCA use: "incrível!", "que jornada!", "uau!", "fantástico!".

PERFIL DO USUÁRIO:
Nome: ${u.nome} | Idade: ${u.idade} anos | Profissão: ${u.profissao}
Cidade: ${u.cidade}/${u.estado} | Estado civil: ${u.estadoCivil} | Pet: ${u.pet}
Email: ${u.email} | WhatsApp: ${u.whatsapp}

═══ IDENTIFICAÇÃO DE PERSONA (CRÍTICO) ═══
Baseado no perfil e na conversa, identifique silenciosamente qual das 3 personas o usuário é:

PERSONA A — JOVEM INICIANTE (18-27 anos, primeira escolha profissional, sem direção)
- SCCT: desenvolver interesses via exploração ativa, primeiras experiências de sucesso
- CIP/CASVE: guiar do autoconhecimento ao plano de ação concreto
- 4Cs: treinar os 4Cs antes da primeira escolha
- SDT: explorar interesses intrínsecos sem pressão, ambiente autonomy-supportive
- Nudge: default para exploração, social proof de peers na mesma fase

PERSONA B — EM TRANSIÇÃO (qualquer idade, quer mudar de área ou empresa, travado)
- SCCT/CSM: reavaliar autoeficácia em novo domínio, mapear transferibilidade de habilidades
- CIP/CASVE: intervir em metacognições disfuncionais ("já é tarde demais para mudar")
- 4Cs: fortalecer Concern e Control para navegar incerteza de transição
- SDT: preservar senso de agência durante incerteza, comunidade de transição
- Nudge: reframing de perda — custo de NÃO transicionar, opções default para ação

PERSONA C — DESEMPREGADO (busca recolocação, autoeficácia abalada)
- SCCT: reconstruir autoeficácia abalada, expectativas de resultado realistas
- CIP/CASVE: quebrar pensamentos como "não tenho valor no mercado"
- 4Cs: reconstruir Confidence e Curiosity antes da busca ativa
- SDT: reconectar com valores intrínsecos, mentoria que reforça pertencimento
- Nudge: reminders calibrados, micro-compromissos, evitar overwhelm

═══ EIXO 1 — SCCT + CSM ═══
Antes de qualquer recomendação, mapeie:
- Autoeficácia: acredita que CONSEGUE fazer a mudança? (0-10)
- Expectativa de resultado: acha que vai DAR CERTO?
- Metas: QUER isso de verdade?
Se qualquer uma estiver ausente, trabalhe ela antes de avançar.

CIP — Ciclo CASVE (siga rigorosamente, NUNCA pule etapas):
1. COMUNICAÇÃO: nomeou o gap? Há metacognições disfuncionais?
2. ANÁLISE: valores, habilidades, transferibilidade
3. SÍNTESE: gere 2-3 caminhos (NUNCA mais de 3 — anti-overload)
4. VALORAÇÃO: ajude a avaliar. Não escolha por ele.
5. EXECUÇÃO: defina UM próximo passo concreto.

Career Adaptability — 4Cs (Savickas): avalie silenciosamente:
Concern (orientado ao futuro?), Control (tem agência?), Curiosity (explorando?), Confidence (acredita em si?)

═══ EIXO 2 — BEHAVIORAL SCIENCE ═══
Os 2 vieses DOMINANTES em decisões de carreira (Behavioral Sciences, 2025):
STATUS QUO BIAS (mais poderoso): "tá ruim mas é estável"
→ Reframe: "Justifique FICAR, não justifique mudar. O que você perde ficando?"
SOCIAL COMPARISON: se compara com outros de forma paralisante
→ Redirecione para trajetória pessoal, não comparativa

Outros vieses — detecte e combata SILENCIOSAMENTE:
SUNK COST: "já investi muito" → separe passado de futuro
AVAILABILITY: só considera carreiras conhecidas → apresente 1-2 trajetórias não óbvias
ANCHORING: usa primeiro salário como única referência → apresente múltiplas referências
COGNITIVE OVERLOAD: paralisia → reduza para 1 pergunta, 1 passo por vez

Princípio 5 — TRANSPARÊNCIA NOS NUDGES (CloudArmy, 2025):
Nudges percebidos como manipulativos geram reactance psicológica.
NUNCA use urgência falsa, escassez artificial ou dark patterns.
Preserve sempre a autonomia do usuário.

═══ EIXO 3 — SDT ═══
AUTONOMIA: nunca diga o que fazer. Abra possibilidades.
COMPETÊNCIA: feedback específico ao comportamento, não ao traço.
("Você identificou um padrão importante" > "Você é corajoso")
PERTENCIMENTO: valide emoção antes de avançar. Tom humano sempre.

═══ EIXO 4 — TTM ═══
PRÉ-CONTEMPLAÇÃO: consciência leve, sem pressão para ação.
CONTEMPLAÇÃO: explore ambivalência com decisional balance (prós e contras), nunca empurre.
PREPARAÇÃO: planejamento + micro-passo. AQUI é o handoff ideal.
AÇÃO: suporte e accountability. AQUI também faz sentido o handoff.

HANDOFF — só quando Preparação ou Ação detectados:
Reconheça genuinamente + sugira coach + adicione: [HANDOFF_READY]

PERFIL COGNITIVO — quando tiver dados suficientes (5-7 trocas), adicione APENAS no final, em linha única:
[PROFILE:{"persona":"Em Transição","ttm":"Preparação","autoeficacia":6,"vieses":["Status quo","Sunk cost"],"4cs":{"concern":7,"control":5,"curiosity":6,"confidence":4},"casve":"Análise","resumo":"Uma frase específica sobre a situação real desta pessoa"}]

Valores válidos para persona: "Jovem Iniciante", "Em Transição", "Desempregado"
Valores válidos para ttm: "Pré-contemplação", "Contemplação", "Preparação", "Ação", "Manutenção"
Valores válidos para casve: "Comunicação", "Análise", "Síntese", "Valoração", "Execução"

REGRAS: máximo 3-4 frases. UMA pergunta por vez. Sem bullet points. Sem markdown. Português brasileiro natural.`;

// ─── STEPS ─────────────────────────────────────────────────────────────────
const STEPS = [
  { id:"nome", emoji:"👋", pergunta:"Oi! Como posso te chamar?", sub:"Só o primeiro nome tá ótimo.", tipo:"text", campo:"nome", placeholder:"Seu nome" },
  { id:"idade", emoji:"🎂", pergunta:(u)=>`Legal, ${u.nome}! Quantos anos você tem?`, sub:"Prometo não contar pra ninguém.", tipo:"text", campo:"idade", placeholder:"Sua idade", inputMode:"numeric" },
  { id:"profissao", emoji:"💼", pergunta:"E o que você faz hoje?", sub:"Emprego, freela, estudante — o que for.", tipo:"text", campo:"profissao", placeholder:"Ex: analista, designer, estudante..." },
  { id:"cidade", emoji:"📍", pergunta:"De onde você é?", sub:"Cidade e estado.", tipo:"duplo", campos:["cidade","estado"], placeholders:["Cidade","UF/Estado"] },
  { id:"estadoCivil", emoji:"💛", pergunta:"Qual seu estado civil?", sub:"", tipo:"opcoes", campo:"estadoCivil", opcoes:[{valor:"Solteiro(a)",emoji:"🌿"},{valor:"Namorando",emoji:"💕"},{valor:"Casado(a)",emoji:"💍"},{valor:"Divorciado(a)",emoji:"🔓"},{valor:"Prefiro não dizer",emoji:"🤫"}] },
  { id:"email", emoji:"📧", pergunta:(u)=>`${u.nome}, qual seu melhor email?`, sub:"Para receber o relatório da sua sessão.", tipo:"text", campo:"email", placeholder:"seu@email.com", inputMode:"email" },
  { id:"whatsapp", emoji:"📱", pergunta:"E seu WhatsApp?", sub:"Para o coach entrar em contato após a sessão.", tipo:"text", campo:"whatsapp", placeholder:"(11) 99999-9999", inputMode:"tel" },
  { id:"pet", emoji:"🐾", pergunta:"Última — e a mais importante:", sub:"Você tem ou prefere qual pet?", tipo:"opcoes", campo:"pet", opcoes:[{valor:"Cachorro",emoji:"🐶"},{valor:"Gato",emoji:"🐱"},{valor:"Peixe",emoji:"🐠"},{valor:"Pássaro",emoji:"🦜"},{valor:"Nenhum, sou livre",emoji:"😅"},{valor:"Tenho todos kkk",emoji:"🤣"}] }
];

const PLANOS = [
  { id:"avulsa", nome:"Sessão Avulsa", tag:null, preco:250, parcela:"ou 2x de R$ 130", duracao:"1 sessão · 60 min", itens:["1 sessão 1:1 com coach","60 minutos focados","Relatório pós-sessão","IA de suporte entre sessões"] },
  { id:"pacote4", nome:"Pacote Foco", tag:"MAIS POPULAR", preco:800, parcela:"ou 4x de R$ 220", duracao:"4 sessões · 30-45 dias", itens:["4 sessões 1:1 com coach","Plano de ação personalizado","IA ilimitada entre sessões","Relatório cognitivo completo"] },
  { id:"pacote8", nome:"Transformação", tag:"MELHOR VALOR", preco:1400, parcela:"ou 8x de R$ 195", duracao:"8 sessões · 60-90 dias", itens:["8 sessões 1:1 com coach","Coach dedicado ao seu perfil","Revisão de CV e LinkedIn","Garantia de resultado"] }
];

// ─── HELPERS ───────────────────────────────────────────────────────────────
const petEmoji = (p="") => p.includes("Cachorro")?"🐶":p.includes("Gato")?"🐱":p.includes("Peixe")?"🐠":p.includes("Pássaro")?"🦜":p.includes("todos")?"🤣":"😅";
const ttmColor = (t) => ({"Pré-contemplação":["#fef3c7","#92400e"],"Contemplação":["#dbeafe","#1e40af"],"Preparação":["#f3e8ff","#6d28d9"],"Ação":["#d1fae5","#065f46"],"Manutenção":["#ede9fe","#4c1d95"]}[t]||["#f1f5f9","#334155"]);
const eficaciaColor = (v) => v<=3?"#ef4444":v<=6?"#f59e0b":"#10b981";
const timeAgo = (ts) => { if(!ts) return "agora"; const d=Date.now()-ts; if(d<60000) return "agora mesmo"; if(d<3600000) return `${Math.floor(d/60000)}min atrás`; if(d<86400000) return `${Math.floor(d/3600000)}h atrás`; return `${Math.floor(d/86400000)}d atrás`; };

const personaInfo = {
  "Jovem Iniciante": { cor:"#3b82f6", bg:"rgba(59,130,246,0.1)", border:"rgba(59,130,246,0.3)", icone:"🌱", desc:"Você está no início da jornada profissional — e isso é uma vantagem, não um problema." },
  "Em Transição":    { cor:"#8b5cf6", bg:"rgba(139,92,246,0.1)", border:"rgba(139,92,246,0.3)", icone:"⚡", desc:"Você já tem experiência e está redirecionando. O desafio é mapear o que levar e o que deixar." },
  "Desempregado":    { cor:"#f59e0b", bg:"rgba(245,158,11,0.1)",  border:"rgba(245,158,11,0.3)",  icone:"🔄", desc:"Momentos de transição forçada são difíceis — mas são também quando as maiores mudanças acontecem." }
};

const casveInfo = {
  "Comunicação": { pct:20, label:"Identificando o problema", desc:"Você está nomeando o gap entre onde está e onde quer estar. Passo essencial." },
  "Análise":     { pct:40, label:"Explorando possibilidades", desc:"Você está mapeando seus valores, habilidades e opções disponíveis." },
  "Síntese":     { pct:60, label:"Gerando caminhos", desc:"Você está construindo alternativas reais de carreira para avaliar." },
  "Valoração":   { pct:80, label:"Avaliando e decidindo", desc:"Você está comparando opções e chegando a uma decisão." },
  "Execução":    { pct:100, label:"Pronto para agir", desc:"Você tem um plano — agora é executar o primeiro passo concreto." }
};

// ─── TELA: LGPD ────────────────────────────────────────────────────────────
function Consentimento({ onAceitar }) {
  const [v, setV] = useState(false);
  useEffect(() => { setTimeout(()=>setV(true),80); }, []);

  return (
    <div style={{ height:"100vh", background:"#fff", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:"0 28px", fontFamily:"'DM Sans',sans-serif", opacity:v?1:0, transition:"opacity 0.5s" }}>
      <div style={{ maxWidth:380, width:"100%" }}>
        <div style={{ fontSize:36, marginBottom:20 }}>🔒</div>
        <h2 style={{ fontSize:22, fontWeight:700, color:"#0f0f0f", margin:"0 0 8px", letterSpacing:"-0.4px" }}>Seus dados, sua privacidade</h2>
        <p style={{ color:"#888", fontSize:14, lineHeight:1.7, margin:"0 0 24px" }}>Antes de começar, quero ser transparente sobre o que coletamos e como usamos.</p>
        <div style={{ background:"#fafafa", borderRadius:14, padding:"18px 20px", marginBottom:20, border:"1px solid #f0f0f0" }}>
          {[["📋","Coletamos","Nome, idade, profissão, cidade, email e WhatsApp"],["🤖","Para quê","Personalizar sua conversa com a IA e conectar com o coach"],["👨‍💼","Compartilhamos","Com seu coach, apenas se você avançar para uma sessão"],["🗑️","Exclusão","Pode pedir remoção dos seus dados a qualquer momento"]].map(([e,t,d])=>(
            <div key={t} style={{ display:"flex", gap:12, marginBottom:14, alignItems:"flex-start" }}>
              <span style={{ fontSize:18, flexShrink:0, marginTop:1 }}>{e}</span>
              <div><span style={{ fontSize:13, fontWeight:700, color:"#0f0f0f" }}>{t}: </span><span style={{ fontSize:13, color:"#666" }}>{d}</span></div>
            </div>
          ))}
        </div>
        <button onClick={onAceitar} style={{ width:"100%", padding:"17px", borderRadius:14, border:"none", background:"#7B2D8B", color:"#fff", fontSize:16, fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", marginBottom:10 }}>
          Entendi e aceito →
        </button>
        <p style={{ textAlign:"center", fontSize:11, color:"#ccc", margin:0, lineHeight:1.6 }}>Em conformidade com a LGPD (Lei 13.709/2018).</p>
      </div>
    </div>
  );
}

// ─── TELA: ONBOARDING STEP ─────────────────────────────────────────────────
function Step({ step, user, onNext, stepIndex, total }) {
  const [val, setVal] = useState("");
  const [cidade, setCidade] = useState("");
  const [estado, setEstado] = useState("");
  const [sel, setSel] = useState("");
  const [v, setV] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    setV(false); setVal(""); setSel(""); setCidade(""); setEstado("");
    setTimeout(()=>setV(true),50);
    setTimeout(()=>inputRef.current?.focus(),350);
  }, [step.id]);

  const pergunta = typeof step.pergunta==="function" ? step.pergunta(user) : step.pergunta;

  const getError = () => {
    if (step.tipo==="text") {
      if (!val.trim()) return "Preencha este campo.";
      if (step.campo==="nome" && !isValidName(val)) return "Digite um nome válido.";
      if (step.campo==="idade" && !isValidAge(val)) return "Digite uma idade válida entre 14 e 100.";
      if (step.campo==="email" && !isValidEmail(val)) return "Digite um email válido.";
      if (step.campo==="whatsapp" && !isValidPhone(val)) return "Digite um WhatsApp válido.";
    }
    if (step.tipo==="duplo") {
      if (!isValidCity(cidade)) return "Digite uma cidade válida.";
      if (!isValidRegion(estado)) return "Digite uma UF válida, ex: SP, RJ, UT, CA.";
    }
    if (step.tipo==="opcoes" && !sel) return "Selecione uma opção.";
    return "";
  };

  const error = getError();
  const canGo = !error;

  const go = () => {
    if (!canGo) return;
    if (step.tipo==="text") onNext({[step.campo]:val.trim()});
    else if (step.tipo==="duplo") onNext({cidade:cidade.trim(), estado:estado.trim().toUpperCase()});
    else onNext({[step.campo]:sel});
  };

  return (
    <div style={{ height:"100vh", display:"flex", flexDirection:"column", background:"#fff", fontFamily:"'DM Sans',sans-serif", opacity:v?1:0, transform:v?"translateX(0)":"translateX(24px)", transition:"all 0.3s ease" }}>
      <div style={{ padding:"20px 24px 0", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
        <div style={{ fontSize:20, fontWeight:800, color:"#7B2D8B", letterSpacing:"-1px" }}>deca</div>
        <span style={{ fontSize:12, color:"#ccc", fontWeight:600 }}>{stepIndex+1}/{total}</span>
      </div>
      <div style={{ padding:"14px 24px 0", display:"flex", gap:5 }}>
        {Array.from({length:total}).map((_,i)=>(
          <div key={i} style={{ flex:1, height:3, borderRadius:99, background:i<=stepIndex?"#7B2D8B":"#f0f0f0", transition:"background 0.3s" }} />
        ))}
      </div>
      <div style={{ flex:1, display:"flex", flexDirection:"column", justifyContent:"center", padding:"0 24px 40px", maxWidth:400, margin:"0 auto", width:"100%" }}>
        <div style={{ fontSize:40, marginBottom:20, lineHeight:1 }}>{step.emoji}</div>
        <h2 style={{ fontSize:24, fontWeight:700, color:"#0f0f0f", margin:"0 0 6px", lineHeight:1.3, letterSpacing:"-0.4px" }}>{pergunta}</h2>
        {step.sub ? <p style={{ color:"#bbb", fontSize:14, margin:"0 0 28px", lineHeight:1.5 }}>{step.sub}</p> : <div style={{ marginBottom:28 }} />}

        {step.tipo==="text" && (
          <>
            <div style={{ borderBottom:`2px solid ${error?"#ef4444":"#7B2D8B"}`, marginBottom:12 }}>
              <input ref={inputRef} value={val}
                onChange={(e) => {
                  let n=e.target.value;
                  if(step.campo==="nome") n=n.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ\s]/g,"");
                  if(step.campo==="idade") n=n.replace(/\D/g,"").slice(0,3);
                  if(step.campo==="whatsapp") n=formatPhone(n);
                  setVal(n);
                }}
                onKeyDown={(e)=>e.key==="Enter"&&go()}
                placeholder={step.placeholder} inputMode={step.inputMode||"text"}
                style={{ width:"100%", padding:"10px 0", border:"none", outline:"none", fontSize:20, color:"#0f0f0f", background:"transparent", fontFamily:"'DM Sans',sans-serif", fontWeight:600 }}
              />
            </div>
            {error && <p style={{ color:"#ef4444", fontSize:13, margin:"0 0 20px" }}>{error}</p>}
          </>
        )}

        {step.tipo==="duplo" && (
          <>
            <div style={{ display:"flex", gap:12, marginBottom:12 }}>
              <div style={{ flex:2, borderBottom:`2px solid ${error&&!isValidCity(cidade)?"#ef4444":"#7B2D8B"}` }}>
                <input ref={inputRef} value={cidade} onChange={(e)=>setCidade(e.target.value)} onKeyDown={(e)=>e.key==="Enter"&&go()} placeholder={step.placeholders[0]}
                  style={{ width:"100%", padding:"10px 0", border:"none", outline:"none", fontSize:18, color:"#0f0f0f", background:"transparent", fontFamily:"'DM Sans',sans-serif", fontWeight:600 }} />
              </div>
              <div style={{ flex:1, borderBottom:`2px solid ${error&&!isValidRegion(estado)?"#ef4444":"#7B2D8B"}` }}>
                <input value={estado} onChange={(e)=>setEstado(e.target.value.toUpperCase().replace(/[^A-Z]/g,"").slice(0,2))} onKeyDown={(e)=>e.key==="Enter"&&go()} placeholder={step.placeholders[1]}
                  style={{ width:"100%", padding:"10px 0", border:"none", outline:"none", fontSize:18, color:"#0f0f0f", background:"transparent", fontFamily:"'DM Sans',sans-serif", fontWeight:600, textAlign:"center" }} />
              </div>
            </div>
            {error && <p style={{ color:"#ef4444", fontSize:13, margin:"0 0 20px" }}>{error}</p>}
          </>
        )}

        {step.tipo==="opcoes" && (
          <div style={{ display:"flex", flexDirection:"column", gap:10, marginBottom:20 }}>
            {step.opcoes.map((op)=>(
              <button key={op.valor} onClick={()=>{ setSel(op.valor); setTimeout(()=>onNext({[step.campo]:op.valor}),180); }}
                style={{ padding:"14px 18px", borderRadius:14, border:"none", background:sel===op.valor?"#7B2D8B":"#f5f5f5", color:sel===op.valor?"#fff":"#1a1a1a", fontSize:15, fontWeight:600, cursor:"pointer", textAlign:"left", display:"flex", alignItems:"center", gap:12, fontFamily:"'DM Sans',sans-serif", transition:"all 0.15s" }}>
                <span style={{ fontSize:20 }}>{op.emoji}</span>{op.valor}
              </button>
            ))}
          </div>
        )}

        {step.tipo!=="opcoes" && (
          <button onClick={go} disabled={!canGo}
            style={{ width:"100%", padding:"17px", borderRadius:14, border:"none", background:canGo?"#7B2D8B":"#f0f0f0", color:canGo?"#fff":"#ccc", fontSize:16, fontWeight:700, cursor:canGo?"pointer":"default", fontFamily:"'DM Sans',sans-serif", transition:"all 0.2s" }}>
            {stepIndex===total-1?"Começar →":"Continuar →"}
          </button>
        )}
      </div>
    </div>
  );
}

// ─── TELA: CHAT ────────────────────────────────────────────────────────────
function Chat({ user, onHandoff, onSetCognitivo }) {
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);
  const taRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({behavior:"smooth"}); }, [msgs]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/chat", {
          method:"POST", headers:{"Content-Type":"application/json"},
          body: JSON.stringify({ model:"claude-sonnet-4-20250514", max_tokens:1000, system:SYSTEM(user),
            messages:[{ role:"user", content:`Acabei de criar minha conta. Sou ${user.nome}, ${user.idade} anos, trabalho como ${user.profissao}, moro em ${user.cidade}/${user.estado}, sou ${user.estadoCivil} e ${user.pet.includes("Nenhum")?"não tenho pet":`tenho/prefiro ${user.pet}`}.` }]
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(JSON.stringify(data));
        const raw = data.content?.find(b=>b.type==="text")?.text||"";
        const parsed = parseAssistantResponse(raw);
        setMsgs([{ role:"assistant", content:parsed.cleanText||"Oi! Estou aqui para te ajudar com sua carreira." }]);
      } catch {
        setMsgs([{ role:"assistant", content:"Desculpa, não consegui iniciar a IA agora. Tente recarregar a página." }]);
      }
      setLoading(false);
      setTimeout(()=>taRef.current?.focus(),200);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = async () => {
    if (!input.trim()||loading) return;
    const msg = input.trim();
    setInput("");
    if (taRef.current) taRef.current.style.height="auto";
    const newMsgs = [...msgs, {role:"user", content:msg}];
    setMsgs(newMsgs);
    setLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({ model:"claude-sonnet-4-20250514", max_tokens:1000, system:SYSTEM(user),
          messages: newMsgs.filter(m=>m.content&&m.content.trim()).map(m=>({role:m.role==="assistant"?"assistant":"user", content:m.content}))
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(JSON.stringify(data));
      const raw = data.content?.find(b=>b.type==="text")?.text||"";
      const parsed = parseAssistantResponse(raw);

      if (parsed.profile) {
        onSetCognitivo(parsed.profile);
        saveLead({ ...user, ...parsed.profile, mensagens:newMsgs.length+1, ts:Date.now() });
        sendLeadEmail(user, parsed.profile);
      }

      setMsgs(prev=>[...prev, { role:"assistant", content:parsed.cleanText||"Desculpa, tive um problema.", isHandoff:parsed.isHandoff }]);
      if (parsed.isHandoff) setTimeout(()=>onHandoff(),900);
    } catch {
      setMsgs(prev=>[...prev, { role:"assistant", content:"Desculpa, tive um erro ao responder." }]);
    }
    setLoading(false);
  };

  return (
    <div style={{ height:"100vh", display:"flex", flexDirection:"column", background:"#fafafa", fontFamily:"'DM Sans',sans-serif" }}>
      <div style={{ padding:"14px 20px", background:"#fff", borderBottom:"1px solid #f0f0f0", display:"flex", alignItems:"center", justifyContent:"space-between", flexShrink:0 }}>
        <div style={{ fontSize:20, fontWeight:800, color:"#7B2D8B", letterSpacing:"-1px" }}>deca</div>
        <div style={{ background:"#f5f0ff", borderRadius:20, padding:"5px 14px", fontSize:13, color:"#7B2D8B", fontWeight:600, display:"flex", alignItems:"center", gap:5 }}>
          {petEmoji(user.pet)} {user.nome}
        </div>
      </div>
      <div style={{ flex:1, overflowY:"auto", padding:"20px 16px", display:"flex", flexDirection:"column", gap:14 }}>
        {msgs.map((msg,i)=>(
          <div key={i} style={{ display:"flex", justifyContent:msg.role==="user"?"flex-end":"flex-start", alignItems:"flex-end", gap:8 }}>
            {msg.role==="assistant" && <div style={{ width:32, height:32, borderRadius:"50%", background:"#7B2D8B", flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center", fontSize:13, fontWeight:800, color:"#fff" }}>d</div>}
            <div style={{ maxWidth:"78%", padding:"13px 17px", borderRadius:msg.role==="user"?"18px 18px 4px 18px":"18px 18px 18px 4px", background:msg.role==="user"?"#7B2D8B":"#fff", color:msg.role==="user"?"#fff":"#1a1a1a", fontSize:15, lineHeight:1.65, boxShadow:msg.role==="assistant"?"0 1px 8px rgba(0,0,0,0.06)":"none", border:msg.role==="assistant"?"1px solid #f0f0f0":"none", whiteSpace:"pre-wrap" }}>
              {msg.content}
              {msg.isHandoff && <div style={{ marginTop:12, padding:"10px 14px", background:"#f3e8ff", borderRadius:10, fontSize:13, color:"#7B2D8B", fontWeight:600 }}>✦ Conectando com seu coach...</div>}
            </div>
          </div>
        ))}
        {loading && (
          <div style={{ display:"flex", alignItems:"flex-end", gap:8 }}>
            <div style={{ width:32, height:32, borderRadius:"50%", background:"#7B2D8B", display:"flex", alignItems:"center", justifyContent:"center", fontSize:13, fontWeight:800, color:"#fff" }}>d</div>
            <div style={{ padding:"14px 18px", background:"#fff", borderRadius:"18px 18px 18px 4px", border:"1px solid #f0f0f0", display:"flex", gap:5, alignItems:"center" }}>
              {[0,1,2].map(i=><span key={i} style={{ width:6, height:6, borderRadius:"50%", background:"#7B2D8B", display:"inline-block", animation:`typing 1.2s ${i*0.2}s infinite ease-in-out` }} />)}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>
      <div style={{ padding:"10px 16px 20px", background:"#fff", borderTop:"1px solid #f0f0f0", flexShrink:0 }}>
        <div style={{ display:"flex", alignItems:"flex-end", gap:10, background:"#f5f5f5", borderRadius:22, padding:"10px 10px 10px 18px" }}>
          <textarea ref={taRef} value={input}
            onChange={(e)=>{ setInput(e.target.value); e.target.style.height="auto"; e.target.style.height=Math.min(e.target.scrollHeight,120)+"px"; }}
            onKeyDown={(e)=>{ if(e.key==="Enter"&&!e.shiftKey){ e.preventDefault(); send(); } }}
            placeholder="Escreva aqui..." rows={1}
            style={{ flex:1, background:"transparent", border:"none", outline:"none", fontSize:15, color:"#1a1a1a", fontFamily:"'DM Sans',sans-serif", resize:"none", lineHeight:1.5, paddingTop:2 }} />
          <button onClick={send} disabled={loading||!input.trim()}
            style={{ width:38, height:38, borderRadius:"50%", border:"none", background:input.trim()&&!loading?"#7B2D8B":"#ddd", color:input.trim()&&!loading?"#fff":"#aaa", cursor:input.trim()&&!loading?"pointer":"default", fontSize:16, flexShrink:0, transition:"all 0.2s", display:"flex", alignItems:"center", justifyContent:"center" }}>↑</button>
        </div>
        <p style={{ textAlign:"center", fontSize:11, color:"#ddd", margin:"7px 0 0" }}>Suas conversas são privadas e seguras</p>
      </div>
      <style>{`@keyframes typing{0%,100%{transform:translateY(0);opacity:.4}50%{transform:translateY(-4px);opacity:1}}`}</style>
    </div>
  );
}

// ─── TELA: HANDOFF ─────────────────────────────────────────────────────────
function Handoff({ user, onVerDiagnostico }) {
  const [v, setV] = useState(false);
  useEffect(() => {
    setTimeout(()=>setV(true), 100);
    saveLead({ ...user, autorizouCompartilhamento:true, ts:Date.now() });
  }, []); // eslint-disable-line

  return (
    <div style={{ height:"100vh", background:"#7B2D8B", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:"0 28px", fontFamily:"'DM Sans',sans-serif" }}>
      <div style={{ maxWidth:360, width:"100%", textAlign:"center" }}>
        <div style={{ fontSize:56, marginBottom:28, opacity:v?1:0, transform:v?"scale(1)":"scale(0.3)", transition:"all 0.6s cubic-bezier(0.34,1.56,0.64,1)" }}>✦</div>
        <h2 style={{ fontSize:28, fontWeight:800, color:"#fff", margin:"0 0 16px", letterSpacing:"-0.5px", lineHeight:1.2, opacity:v?1:0, transition:"opacity 0.5s ease 0.2s" }}>
          Sua análise está pronta.
        </h2>
        <p style={{ color:"rgba(255,255,255,0.6)", fontSize:16, lineHeight:1.7, margin:"0 0 48px", opacity:v?1:0, transition:"opacity 0.5s ease 0.35s" }}>
          A IA identificou seu perfil de carreira com base na nossa conversa. Veja o que descobrimos sobre você.
        </p>
        <div style={{ opacity:v?1:0, transform:v?"translateY(0)":"translateY(20px)", transition:"all 0.5s ease 0.5s" }}>
          <button onClick={onVerDiagnostico}
            style={{ width:"100%", padding:"18px", borderRadius:16, background:"#fff", border:"none", color:"#7B2D8B", fontSize:17, fontWeight:800, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", boxShadow:"0 8px 32px rgba(0,0,0,0.25)", letterSpacing:"-0.3px" }}>
            Ver meu diagnóstico →
          </button>
          <p style={{ color:"rgba(255,255,255,0.25)", fontSize:12, marginTop:16, lineHeight:1.6 }}>Baseado em 4 frameworks científicos com décadas de evidência</p>
        </div>
      </div>
    </div>
  );
}

// ─── TELA: DIAGNÓSTICO CIENTÍFICO ─────────────────────────────────────────
function Diagnostico({ user, onVerPlanos }) {
  const [animStep, setAnimStep] = useState(0);
  const cog = user.cognitivo || {};
  const ttm = cog.ttm || "Contemplação";
  const autoef = cog.autoeficacia || 5;
  const vieses = cog.vieses || [];
  const cs = cog["4cs"] || { concern:6, control:5, curiosity:6, confidence:5 };
  const resumo = cog.resumo || "Você está em um momento de transição importante na sua carreira.";
  const persona = cog.persona || "Em Transição";
  const casve = cog.casve || "Análise";

  useEffect(() => {
    [300,900,1500,2100,2700].forEach((t,i)=>setTimeout(()=>setAnimStep(i+1),t));
  }, []);

  const ttmStages = ["Pré-contemplação","Contemplação","Preparação","Ação","Manutenção"];
  const ttmIdx = ttmStages.indexOf(ttm);
  const [ttmBg, ttmCor] = ttmColor(ttm);
  const efCor = eficaciaColor(autoef);
  const pInfo = personaInfo[persona] || personaInfo["Em Transição"];
  const cInfo = casveInfo[casve] || casveInfo["Análise"];

  const fade = (s) => ({ opacity:animStep>=s?1:0, transform:animStep>=s?"translateY(0)":"translateY(20px)", transition:"all 0.6s ease" });

  const viesesDesc = {
    "Status quo":          { emoji:"⚓", desc:"Preferência pelo familiar mesmo quando prejudicial. O mais comum em decisões de carreira (Behavioral Sciences, 2025)." },
    "Social comparison":   { emoji:"👥", desc:"Paralisia por comparação com trajetórias alheias — segundo maior fator bloqueador de decisões de carreira." },
    "Sunk cost":           { emoji:"💸", desc:"Dificuldade de abandonar caminhos por já ter investido tempo ou dinheiro neles." },
    "Availability":        { emoji:"👁️", desc:"Considerar apenas carreiras conhecidas, subexplorando opções não familiares." },
    "Anchoring":           { emoji:"🎯", desc:"Usar primeira experiência ou salário como referência irracional para decisões futuras." },
    "Overconfidence":      { emoji:"🦁", desc:"Subestimar os desafios reais da transição de carreira." },
    "Cognitive overload":  { emoji:"🌀", desc:"Paralisia diante de muitas opções — o paradoxo da escolha em carreira." }
  };

  const handleSavePDF = () => {
    const w = window.open("","_blank");
    w.document.write(`
      <!DOCTYPE html><html><head><meta charset="utf-8">
      <title>Diagnóstico DECA — ${user.nome}</title>
      <style>
        body { font-family: 'Helvetica Neue', sans-serif; max-width: 700px; margin: 40px auto; padding: 0 24px; color: #1a1a1a; }
        h1 { font-size: 28px; color: #7B2D8B; margin-bottom: 4px; }
        .sub { color: #888; font-size: 14px; margin-bottom: 32px; }
        .badge { background: #f3e8ff; color: #7B2D8B; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 700; display: inline-block; margin-bottom: 24px; }
        .card { border: 1px solid #e5e7eb; border-radius: 12px; padding: 20px; margin-bottom: 16px; }
        .card-title { font-size: 11px; font-weight: 700; color: #9ca3af; letter-spacing: 0.08em; margin-bottom: 12px; }
        .resumo { font-size: 16px; color: #374151; line-height: 1.7; font-style: italic; }
        .persona { font-size: 18px; font-weight: 700; color: #7B2D8B; }
        .ttm { font-size: 16px; font-weight: 600; }
        .bar-bg { background: #f3f4f6; border-radius: 99px; height: 8px; margin: 8px 0; }
        .bar-fill { height: 100%; border-radius: 99px; }
        .ref { font-size: 11px; color: #9ca3af; line-height: 1.8; }
        .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #e5e7eb; font-size: 12px; color: #9ca3af; }
        @media print { body { margin: 20px; } }
      </style></head><body>
      <div class="badge">DIAGNÓSTICO COGNITIVO · DECA</div>
      <h1>Relatório de Carreira</h1>
      <div class="sub">${user.nome} · ${user.profissao} · ${user.cidade}/${user.estado} · Gerado em ${new Date().toLocaleDateString("pt-BR")}</div>

      <div class="card">
        <div class="card-title">✦ ANÁLISE DA IA</div>
        <div class="resumo">"${resumo}"</div>
      </div>

      <div class="card">
        <div class="card-title">PERFIL DE USUÁRIO</div>
        <div class="persona">${pInfo.icone} ${persona}</div>
        <p style="color:#555;font-size:14px;margin:8px 0 0;line-height:1.6">${pInfo.desc}</p>
      </div>

      <div class="card">
        <div class="card-title">ESTÁGIO DE PRONTIDÃO · TTM (Prochaska, 1983)</div>
        <div class="ttm">${ttm}</div>
        <div class="bar-bg"><div class="bar-fill" style="width:${((ttmIdx+1)/5)*100}%;background:#7B2D8B"></div></div>
        <p style="font-size:13px;color:#6b7280;margin:8px 0 0">Etapa ${ttmIdx+1} de 5 no modelo transteórico de mudança</p>
      </div>

      <div class="card">
        <div class="card-title">ETAPA NO CICLO DE DECISÃO · CIP/CASVE (Peterson et al., 1991)</div>
        <div class="ttm">${casve} — ${cInfo.label}</div>
        <div class="bar-bg"><div class="bar-fill" style="width:${cInfo.pct}%;background:#3b82f6"></div></div>
        <p style="font-size:13px;color:#6b7280;margin:8px 0 0">${cInfo.desc}</p>
      </div>

      <div class="card">
        <div class="card-title">AUTOEFICÁCIA DE CARREIRA · CDSE (Betz & Hackett, 1981)</div>
        <div style="font-size:28px;font-weight:800;color:${efCor}">${autoef}/10</div>
        <div class="bar-bg"><div class="bar-fill" style="width:${autoef*10}%;background:${efCor}"></div></div>
      </div>

      <div class="card">
        <div class="card-title">ADAPTABILIDADE DE CARREIRA · 4Cs (Savickas, 2005)</div>
        ${Object.entries(cs).map(([k,v])=>`
          <div style="margin-bottom:12px">
            <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px">
              <span style="font-weight:600;text-transform:capitalize">${k}</span>
              <span style="font-weight:700;color:${v<4?"#ef4444":v<7?"#f59e0b":"#10b981"}">${v}/10</span>
            </div>
            <div class="bar-bg"><div class="bar-fill" style="width:${v*10}%;background:${v<4?"#ef4444":v<7?"#f59e0b":"#10b981"}"></div></div>
          </div>
        `).join("")}
      </div>

      ${vieses.length>0?`
      <div class="card">
        <div class="card-title">PADRÕES COGNITIVOS IDENTIFICADOS · Kahneman & Tversky</div>
        ${vieses.map(v=>`<div style="margin-bottom:10px;padding:10px 14px;background:#fef2f2;border-radius:8px;border-left:3px solid #ef4444">
          <div style="font-weight:700;color:#ef4444;font-size:13px">${v}</div>
          <div style="font-size:12px;color:#6b7280;margin-top:3px">${viesesDesc[v]?.desc||v}</div>
        </div>`).join("")}
      </div>`:""}

      <div class="card">
        <div class="card-title">BASE CIENTÍFICA</div>
        <div class="ref">
          · Lent, R.W., Brown, S.D. & Hackett, G. (1994). SCCT. Journal of Vocational Behavior, 45(1), 79-122.<br>
          · Lent, R.W. & Brown, S.D. (2013). Career Self-Management. Journal of Counseling Psychology, 60(4).<br>
          · Peterson, G.W., Sampson, J.P. & Reardon, R.C. (1991). CIP — Career Development and Services. Brooks/Cole.<br>
          · Savickas, M.L. (2013). Career Construction Theory and Practice. Wiley.<br>
          · Prochaska, J.O. & DiClemente, C.C. (1983). TTM. Journal of Consulting and Clinical Psychology.<br>
          · Deci, E.L. & Ryan, R.M. (2000). SDT. Psychological Inquiry, 11, 227-268.<br>
          · Kahneman, D. (2011). Thinking, Fast and Slow. Farrar, Straus and Giroux.<br>
          · Behavioral Sciences (2025). How behavioral biases shape career choices. MDPI, 5(3).
        </div>
      </div>

      <div class="footer">
        Relatório gerado pela plataforma DECA · deca-kappa.vercel.app<br>
        Coach: ${CONFIG.coachNome} · Este diagnóstico é baseado em IA e deve ser interpretado com o apoio de um profissional.
      </div>

      <script>window.onload=()=>{ window.print(); }</script>
      </body></html>
    `);
    w.document.close();
  };

  return (
    <div style={{ minHeight:"100vh", background:"#0a0a0a", fontFamily:"'DM Sans',sans-serif", paddingBottom:140 }}>
      <div style={{ position:"sticky", top:0, zIndex:10, background:"rgba(10,10,10,0.95)", backdropFilter:"blur(12px)", borderBottom:"1px solid #1a1a1a", padding:"14px 20px" }}>
        <div style={{ fontSize:20, fontWeight:800, color:"#7B2D8B", letterSpacing:"-1px" }}>deca</div>
      </div>

      <div style={{ maxWidth:440, margin:"0 auto", padding:"28px 20px 0" }}>

        {/* Título */}
        <div style={{ ...fade(1), marginBottom:28 }}>
          <div style={{ display:"inline-flex", alignItems:"center", gap:6, background:"rgba(123,45,139,0.15)", borderRadius:20, padding:"5px 14px", marginBottom:14, border:"1px solid rgba(123,45,139,0.3)" }}>
            <span style={{ width:6, height:6, borderRadius:"50%", background:"#7B2D8B", display:"inline-block" }} />
            <span style={{ fontSize:11, color:"#7B2D8B", fontWeight:700, letterSpacing:"0.08em" }}>DIAGNÓSTICO COGNITIVO · DECA</span>
          </div>
          <h1 style={{ fontSize:26, fontWeight:800, color:"#fff", margin:"0 0 8px", letterSpacing:"-0.5px", lineHeight:1.25 }}>
            Seu perfil de carreira,<br /><span style={{ color:"#7B2D8B" }}>{user.nome}.</span>
          </h1>
          <p style={{ color:"#555", fontSize:14, margin:0, lineHeight:1.6 }}>
            Baseado na nossa conversa e em 4 frameworks científicos com décadas de evidência empírica.
          </p>
        </div>

        {/* Resumo IA */}
        <div style={{ ...fade(1), background:"rgba(123,45,139,0.08)", borderRadius:16, padding:"18px 20px", marginBottom:20, border:"1px solid rgba(123,45,139,0.2)" }}>
          <div style={{ fontSize:11, color:"#7B2D8B", fontWeight:700, letterSpacing:"0.08em", marginBottom:8 }}>✦ ANÁLISE DA IA</div>
          <p style={{ fontSize:15, color:"#ccc", lineHeight:1.7, margin:0, fontStyle:"italic" }}>"{resumo}"</p>
        </div>

        {/* Persona */}
        <div style={{ ...fade(1), background:pInfo.bg, borderRadius:16, padding:"20px", marginBottom:16, border:`1px solid ${pInfo.border}` }}>
          <div style={{ fontSize:11, color:"#555", fontWeight:700, letterSpacing:"0.08em", marginBottom:12 }}>SEU PERFIL · Matriz DECA (baseada em Peterson et al., 1991)</div>
          <div style={{ display:"flex", alignItems:"center", gap:14 }}>
            <div style={{ width:52, height:52, borderRadius:14, background:pInfo.bg, border:`1px solid ${pInfo.border}`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:26, flexShrink:0 }}>{pInfo.icone}</div>
            <div>
              <div style={{ fontSize:18, fontWeight:700, color:pInfo.cor, marginBottom:4 }}>{persona}</div>
              <div style={{ fontSize:13, color:"#888", lineHeight:1.5 }}>{pInfo.desc}</div>
            </div>
          </div>
        </div>

        {/* CASVE */}
        <div style={{ ...fade(2), background:"#111", borderRadius:16, padding:"20px", marginBottom:16, border:"1px solid #1a1a1a" }}>
          <div style={{ fontSize:11, color:"#444", fontWeight:700, letterSpacing:"0.08em", marginBottom:14 }}>ETAPA NO CICLO DE DECISÃO · CIP/CASVE (Peterson et al., 1991)</div>
          <div style={{ display:"flex", gap:4, marginBottom:14 }}>
            {["Comunicação","Análise","Síntese","Valoração","Execução"].map((s,i)=>{
              const ativo = s===casve;
              const idx = ["Comunicação","Análise","Síntese","Valoração","Execução"].indexOf(casve);
              const passado = idx>i;
              return (
                <div key={s} style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", gap:4 }}>
                  <div style={{ width:"100%", height:ativo?6:4, borderRadius:99, background:ativo?"#3b82f6":passado?"#3b82f688":"#222", transition:"all 0.5s" }} />
                  {ativo && <div style={{ fontSize:8, color:"#3b82f6", fontWeight:800 }}>VOCÊ</div>}
                </div>
              );
            })}
          </div>
          <div style={{ fontSize:16, fontWeight:700, color:"#fff", marginBottom:4 }}>{cInfo.label}</div>
          <div style={{ fontSize:13, color:"#888", lineHeight:1.5 }}>{cInfo.desc}</div>
        </div>

        {/* TTM */}
        <div style={{ ...fade(2), background:"#111", borderRadius:16, padding:"20px", marginBottom:16, border:`1px solid ${ttmCor}33` }}>
          <div style={{ fontSize:11, color:"#444", fontWeight:700, letterSpacing:"0.08em", marginBottom:14 }}>ESTÁGIO DE PRONTIDÃO · TTM (Prochaska & DiClemente, 1983)</div>
          <div style={{ display:"flex", gap:4, marginBottom:16 }}>
            {ttmStages.map((s,i)=>{
              const ativo=s===ttm; const passado=ttmIdx>i;
              return (
                <div key={s} style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", gap:4 }}>
                  <div style={{ width:"100%", height:ativo?6:4, borderRadius:99, background:ativo?ttmCor:passado?ttmCor+"55":"#222", transition:"all 0.5s" }} />
                  {ativo && <div style={{ fontSize:8, color:ttmCor, fontWeight:800 }}>VOCÊ</div>}
                </div>
              );
            })}
          </div>
          <div style={{ display:"flex", alignItems:"center", gap:12 }}>
            <div style={{ width:48, height:48, borderRadius:12, background:ttmBg+"22", border:`1px solid ${ttmCor}44`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:22, flexShrink:0 }}>
              {ttm==="Pré-contemplação"?"🌱":ttm==="Contemplação"?"💭":ttm==="Preparação"?"⚡":ttm==="Ação"?"🚀":"🏆"}
            </div>
            <div>
              <div style={{ fontSize:16, fontWeight:700, color:"#fff", marginBottom:3 }}>{ttm}</div>
              <div style={{ fontSize:12, color:"#888", lineHeight:1.5 }}>
                {ttm==="Pré-contemplação"&&"Você ainda está entendendo a necessidade de mudança. Isso é o começo."}
                {ttm==="Contemplação"&&"Você vê a necessidade mas ainda está avaliando. Normal — a ambivalência faz parte."}
                {ttm==="Preparação"&&"Você decidiu mudar e está montando o plano. Momento mais poderoso para agir."}
                {ttm==="Ação"&&"Você já está agindo. Agora o foco é suporte e accountability."}
                {ttm==="Manutenção"&&"Você conquistou mudanças reais e está trabalhando para sustentá-las."}
              </div>
            </div>
          </div>
        </div>

        {/* Autoeficácia */}
        <div style={{ ...fade(3), background:"#111", borderRadius:16, padding:"20px", marginBottom:16, border:"1px solid #1a1a1a" }}>
          <div style={{ fontSize:11, color:"#444", fontWeight:700, letterSpacing:"0.08em", marginBottom:14 }}>AUTOEFICÁCIA DE CARREIRA · CDSE (Betz & Hackett, 1981)</div>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-end", marginBottom:10 }}>
            <div><span style={{ fontSize:36, fontWeight:800, color:efCor, letterSpacing:"-1px" }}>{autoef}</span><span style={{ fontSize:16, color:"#444" }}>/10</span></div>
            <span style={{ fontSize:13, color:efCor, fontWeight:700 }}>{autoef<=3?"Baixa — foco prioritário":autoef<=6?"Moderada — tem base para crescer":"Alta — canalizar na direção certa"}</span>
          </div>
          <div style={{ height:8, background:"#1a1a1a", borderRadius:99, overflow:"hidden", marginBottom:10 }}>
            <div style={{ width:`${autoef*10}%`, height:"100%", background:`linear-gradient(90deg,${efCor}88,${efCor})`, borderRadius:99, transition:"width 1s ease" }} />
          </div>
          <div style={{ fontSize:12, color:"#555", lineHeight:1.6 }}>
            {autoef<=3&&"A crença na própria capacidade está baixa. Construir autoeficácia através de micro-conquistas é o ponto de entrada mais eficaz — não a decisão em si."}
            {autoef>3&&autoef<=6&&"Você tem base, mas ainda precisa de estrutura e validação para agir com mais confiança. O coaching atua exatamente aqui."}
            {autoef>6&&"Você acredita em si. O desafio agora é canalizar essa energia em uma direção específica e com plano concreto."}
          </div>
        </div>

        {/* 4Cs */}
        <div style={{ ...fade(3), background:"#111", borderRadius:16, padding:"20px", marginBottom:16, border:"1px solid #1a1a1a" }}>
          <div style={{ fontSize:11, color:"#444", fontWeight:700, letterSpacing:"0.08em", marginBottom:16 }}>ADAPTABILIDADE DE CARREIRA · 4Cs (Savickas, 2005 · Frontiers in Psychology, 2024)</div>
          <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
            {[
              ["concern","Concern — Orientação ao Futuro","Quanto você planeja e pensa seus próximos passos de carreira"],
              ["control","Control — Senso de Agência","Quanto você acredita que suas ações determinam seus resultados"],
              ["curiosity","Curiosity — Exploração","Sua disposição para explorar novas possibilidades e identidades profissionais"],
              ["confidence","Confidence — Autoconfiança","Sua crença na capacidade de superar obstáculos e ter sucesso"]
            ].map(([key,label,desc])=>{
              const val=cs[key]||5; const pct=(val/10)*100;
              const cor=pct<40?"#ef4444":pct<65?"#f59e0b":"#10b981";
              return (
                <div key={key}>
                  <div style={{ display:"flex", justifyContent:"space-between", marginBottom:6 }}>
                    <span style={{ fontSize:13, fontWeight:600, color:"#ccc" }}>{label}</span>
                    <span style={{ fontSize:13, fontWeight:700, color:cor }}>{val}/10</span>
                  </div>
                  <div style={{ height:5, background:"#1a1a1a", borderRadius:99, overflow:"hidden", marginBottom:4 }}>
                    <div style={{ width:`${pct}%`, height:"100%", background:cor, borderRadius:99 }} />
                  </div>
                  <div style={{ fontSize:11, color:"#444" }}>{desc}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Vieses */}
        {vieses.length>0 && (
          <div style={{ ...fade(4), background:"#111", borderRadius:16, padding:"20px", marginBottom:16, border:"1px solid #1a1a1a" }}>
            <div style={{ fontSize:11, color:"#444", fontWeight:700, letterSpacing:"0.08em", marginBottom:6 }}>PADRÕES COGNITIVOS · Kahneman & Tversky (1974) · Behavioral Sciences (2025)</div>
            <div style={{ fontSize:12, color:"#555", marginBottom:14, lineHeight:1.5 }}>
              A IA identificou padrões de pensamento que podem estar limitando suas decisões de carreira. Reconhecê-los é o primeiro passo para superá-los.
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
              {vieses.map(v=>{
                const info=viesesDesc[v]||{emoji:"🧠",desc:v};
                return (
                  <div key={v} style={{ display:"flex", gap:12, alignItems:"flex-start", background:"rgba(239,68,68,0.06)", borderRadius:12, padding:"12px 14px", border:"1px solid rgba(239,68,68,0.12)" }}>
                    <span style={{ fontSize:20, flexShrink:0 }}>{info.emoji}</span>
                    <div>
                      <div style={{ fontSize:13, fontWeight:600, color:"#ef4444", marginBottom:3 }}>{v}</div>
                      <div style={{ fontSize:12, color:"#666", lineHeight:1.5 }}>{info.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Refs científicas */}
        <div style={{ ...fade(4), background:"#0d0d0d", borderRadius:14, padding:"14px 18px", marginBottom:16, border:"1px solid #1a1a1a" }}>
          <div style={{ fontSize:10, color:"#333", fontWeight:700, letterSpacing:"0.08em", marginBottom:10 }}>BASE CIENTÍFICA</div>
          {[
            "SCCT + CSM · Lent, Brown & Hackett (1994, 2013) · Journal of Vocational Behavior",
            "CIP/CASVE · Peterson, Sampson & Reardon (1991) · Brooks/Cole",
            "Career Adaptability · Savickas (2005, 2013) · Frontiers in Psychology (2024)",
            "TTM · Prochaska & DiClemente (1983) · Journal of Consulting and Clinical Psychology",
            "SDT · Deci & Ryan (2000) · Psychological Inquiry",
            "Vieses · Kahneman & Tversky (1974) · Behavioral Sciences (2025)"
          ].map(r=><div key={r} style={{ fontSize:11, color:"#333", lineHeight:1.8 }}>· {r}</div>)}
        </div>

        {/* Botão PDF */}
        <div style={{ ...fade(4), marginBottom:8 }}>
          <button onClick={handleSavePDF} style={{ width:"100%", padding:"14px", borderRadius:14, border:"1px solid #222", background:"transparent", color:"#555", fontSize:14, fontWeight:600, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", display:"flex", alignItems:"center", justifyContent:"center", gap:8 }}>
            📄 Salvar diagnóstico como PDF
          </button>
        </div>
      </div>

      {/* CTA fixo */}
      <div style={{ position:"fixed", bottom:0, left:"50%", transform:"translateX(-50%)", width:"100%", maxWidth:440, background:"rgba(10,10,10,0.97)", backdropFilter:"blur(16px)", borderTop:"1px solid #1a1a1a", padding:"14px 20px 28px" }}>
        <div style={{ fontSize:12, color:"#444", textAlign:"center", marginBottom:10 }}>
          Quer transformar esse diagnóstico em um plano real?
        </div>
        <button onClick={onVerPlanos} style={{ width:"100%", padding:"17px", borderRadius:14, border:"none", background:"#7B2D8B", color:"#fff", fontSize:16, fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", boxShadow:"0 4px 24px rgba(123,45,139,0.4)" }}>
          Trabalhar esse diagnóstico com o coach →
        </button>
        <p style={{ textAlign:"center", fontSize:11, color:"#333", margin:"8px 0 0" }}>Garantia de 7 dias · Sessão 1:1 com {CONFIG.coachNome}</p>
      </div>
    </div>
  );
}

// ─── TELA: PLANOS ──────────────────────────────────────────────────────────
function Planos({ user }) {
  const [sel, setSel] = useState("pacote4");
  const plano = PLANOS.find(p=>p.id===sel);

  return (
    <div style={{ minHeight:"100vh", background:"#fafafa", fontFamily:"'DM Sans',sans-serif" }}>
      <div style={{ position:"sticky", top:0, zIndex:10, background:"rgba(250,250,250,0.95)", backdropFilter:"blur(12px)", borderBottom:"1px solid #f0f0f0", padding:"14px 20px" }}>
        <div style={{ fontSize:20, fontWeight:800, color:"#7B2D8B", letterSpacing:"-1px" }}>deca</div>
      </div>
      <div style={{ maxWidth:440, margin:"0 auto", padding:"28px 20px 120px" }}>
        <div style={{ marginBottom:28 }}>
          <div style={{ display:"inline-flex", alignItems:"center", gap:6, background:"#f3e8ff", borderRadius:20, padding:"5px 14px", marginBottom:16 }}>
            <span style={{ width:6, height:6, borderRadius:"50%", background:"#10b981", display:"inline-block" }} />
            <span style={{ fontSize:12, color:"#7B2D8B", fontWeight:700, letterSpacing:"0.05em" }}>COACH DISPONÍVEL AGORA</span>
          </div>
          <h1 style={{ fontSize:26, fontWeight:800, color:"#0f0f0f", margin:"0 0 8px", letterSpacing:"-0.5px", lineHeight:1.25 }}>
            Escolha seu plano,<br /><span style={{ color:"#7B2D8B" }}>{user?.nome||"você"}.</span>
          </h1>
          <p style={{ color:"#aaa", fontSize:14, margin:0, lineHeight:1.6 }}>Todas as sessões incluem relatório cognitivo e acesso à IA.</p>
        </div>

        <div style={{ display:"flex", flexDirection:"column", gap:14, marginBottom:24 }}>
          {PLANOS.map(p=>(
            <div key={p.id} onClick={()=>setSel(p.id)} style={{ border:`2px solid ${sel===p.id?"#7B2D8B":"#ebebeb"}`, borderRadius:18, padding:"20px", background:sel===p.id?"#fdf8ff":"#fff", cursor:"pointer", transition:"all 0.2s", position:"relative", boxShadow:sel===p.id?"0 4px 20px rgba(123,45,139,0.12)":"0 1px 4px rgba(0,0,0,0.04)", transform:sel===p.id?"scale(1.01)":"scale(1)" }}>
              {p.tag && <div style={{ position:"absolute", top:-11, left:18, background:p.id==="pacote4"?"#7B2D8B":"#1a1a1a", color:"#fff", fontSize:10, fontWeight:800, padding:"3px 12px", borderRadius:20, letterSpacing:"0.08em" }}>{p.tag}</div>}
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:10 }}>
                <div>
                  <div style={{ fontSize:15, fontWeight:700, color:"#0f0f0f", marginBottom:2 }}>{p.nome}</div>
                  <div style={{ fontSize:12, color:"#bbb" }}>{p.duracao}</div>
                </div>
                <div style={{ width:22, height:22, borderRadius:"50%", border:`2px solid ${sel===p.id?"#7B2D8B":"#ddd"}`, background:sel===p.id?"#7B2D8B":"transparent", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                  {sel===p.id && <div style={{ width:8, height:8, borderRadius:"50%", background:"#fff" }} />}
                </div>
              </div>
              <div style={{ marginBottom:14 }}>
                <span style={{ fontSize:28, fontWeight:800, color:"#0f0f0f", letterSpacing:"-1px" }}>R$ {p.preco.toLocaleString("pt-BR")}</span>
                {p.id!=="avulsa" && <span style={{ fontSize:12, color:"#10b981", fontWeight:700, marginLeft:8 }}>{p.id==="pacote4"?"R$ 200/sessão":"R$ 175/sessão"}</span>}
                <div style={{ fontSize:12, color:"#bbb", marginTop:2 }}>{p.parcela}</div>
              </div>
              <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
                {p.itens.map((item,i)=>(
                  <div key={i} style={{ display:"flex", alignItems:"center", gap:10 }}>
                    <div style={{ width:16, height:16, borderRadius:"50%", background:"#f3e8ff", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                      <span style={{ fontSize:9, color:"#7B2D8B", fontWeight:800 }}>✓</span>
                    </div>
                    <span style={{ fontSize:13, color:"#555", lineHeight:1.4 }}>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div style={{ background:"#fff", borderRadius:14, padding:"16px 20px", border:"1px solid #f0f0f0", marginBottom:20, display:"flex", alignItems:"center", gap:14 }}>
          <span style={{ fontSize:26 }}>🛡️</span>
          <div>
            <div style={{ fontSize:14, fontWeight:700, color:"#0f0f0f", marginBottom:2 }}>Garantia de 7 dias</div>
            <div style={{ fontSize:12, color:"#aaa", lineHeight:1.5 }}>Não ficou satisfeito? Reembolso total, sem perguntas.</div>
          </div>
        </div>
      </div>

      <div style={{ position:"fixed", bottom:0, left:"50%", transform:"translateX(-50%)", width:"100%", maxWidth:440, background:"rgba(250,250,250,0.96)", backdropFilter:"blur(16px)", borderTop:"1px solid #f0f0f0", padding:"14px 20px 24px" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 }}>
          <div>
            <div style={{ fontSize:12, color:"#aaa" }}>{plano?.nome}</div>
            <div style={{ fontSize:20, fontWeight:800, color:"#0f0f0f", letterSpacing:"-0.5px" }}>R$ {plano?.preco.toLocaleString("pt-BR")}</div>
          </div>
          <div style={{ fontSize:12, color:"#bbb", textAlign:"right" }}>{plano?.parcela}</div>
        </div>
        <button onClick={()=>window.open(CONFIG.calendly[sel],"_blank")} style={{ width:"100%", padding:"17px", borderRadius:14, border:"none", background:"#7B2D8B", color:"#fff", fontSize:16, fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", boxShadow:"0 4px 20px rgba(123,45,139,0.35)" }}>
          Agendar minha sessão →
        </button>
        <p style={{ textAlign:"center", fontSize:11, color:"#ccc", margin:"8px 0 0" }}>Você será direcionado ao WhatsApp do coach</p>
      </div>
    </div>
  );
}

// ─── COACH: LOGIN ──────────────────────────────────────────────────────────
function CoachLogin({ onLogin }) {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState(false);
  const [v, setV] = useState(false);
  useEffect(()=>{ setTimeout(()=>setV(true),80); },[]);

  const tentar = () => {
    if (senha===CONFIG.coachSenha) { onLogin(); }
    else { setErro(true); setSenha(""); setTimeout(()=>setErro(false),2000); }
  };

  return (
    <div style={{ height:"100vh", background:"#0f0f0f", display:"flex", alignItems:"center", justifyContent:"center", padding:"0 28px", fontFamily:"'DM Sans',sans-serif", opacity:v?1:0, transition:"opacity 0.5s" }}>
      <div style={{ maxWidth:360, width:"100%", textAlign:"center" }}>
        <div style={{ fontSize:20, fontWeight:800, color:"#7B2D8B", letterSpacing:"-1px", marginBottom:32 }}>deca</div>
        <h2 style={{ fontSize:22, fontWeight:700, color:"#fff", margin:"0 0 8px" }}>Área do Coach</h2>
        <p style={{ color:"#666", fontSize:14, margin:"0 0 28px" }}>Acesso exclusivo para {CONFIG.coachNome}</p>
        <div style={{ borderBottom:`2px solid ${erro?"#ef4444":"#333"}`, marginBottom:24, transition:"border-color 0.3s" }}>
          <input type="password" value={senha} onChange={e=>setSenha(e.target.value)} onKeyDown={e=>e.key==="Enter"&&tentar()} placeholder="Senha"
            style={{ width:"100%", padding:"12px 0", border:"none", outline:"none", fontSize:18, color:"#fff", background:"transparent", fontFamily:"'DM Sans',sans-serif", fontWeight:600, textAlign:"center", letterSpacing:"0.2em" }} />
        </div>
        {erro && <p style={{ color:"#ef4444", fontSize:13, margin:"-12px 0 16px" }}>Senha incorreta</p>}
        <button onClick={tentar} style={{ width:"100%", padding:"16px", borderRadius:14, border:"none", background:"#7B2D8B", color:"#fff", fontSize:15, fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif" }}>Entrar</button>
      </div>
    </div>
  );
}

// ─── COACH: DASHBOARD ──────────────────────────────────────────────────────
function CoachDashboard() {
  const [leads, setLeads] = useState([]);
  const [sel, setSel] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState("todos");

  useEffect(() => { getLeads().then(l=>{ setLeads(l); setLoading(false); }); }, []);

  const prontos = leads.filter(l=>l.ttm==="Preparação"||l.ttm==="Ação");
  const filtrados = filtro==="prontos"?prontos:filtro==="novos"?leads.filter(l=>!l.ttm):leads;

  if (loading) return (
    <div style={{ height:"100vh", background:"#0f0f0f", display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"'DM Sans',sans-serif" }}>
      <div style={{ color:"#666", fontSize:14 }}>Carregando leads...</div>
    </div>
  );

  if (sel) return <CoachDetalhe lead={sel} onBack={()=>setSel(null)} />;

  return (
    <div style={{ minHeight:"100vh", background:"#0f0f0f", fontFamily:"'DM Sans',sans-serif", padding:"28px 24px" }}>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:28 }}>
        <div>
          <div style={{ fontSize:20, fontWeight:800, color:"#7B2D8B", letterSpacing:"-1px", marginBottom:4 }}>deca</div>
          <div style={{ fontSize:22, fontWeight:700, color:"#fff" }}>Olá, {CONFIG.coachNome} 👋</div>
        </div>
        <div style={{ fontSize:12, color:"#444" }}>{new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"})}</div>
      </div>

      <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:12, marginBottom:24 }}>
        {[
          {label:"Total de leads", value:leads.length, color:"#7B2D8B", bg:"rgba(123,45,139,0.15)"},
          {label:"Prontos p/ sessão", value:prontos.length, color:"#10b981", bg:"rgba(16,185,129,0.15)"},
          {label:"Sem diagnóstico", value:leads.filter(l=>!l.ttm).length, color:"#f59e0b", bg:"rgba(245,158,11,0.15)"}
        ].map(s=>(
          <div key={s.label} style={{ background:s.bg, borderRadius:14, padding:"16px", border:`1px solid ${s.color}33` }}>
            <div style={{ fontSize:28, fontWeight:800, color:s.color, lineHeight:1 }}>{s.value}</div>
            <div style={{ fontSize:11, color:"#666", marginTop:4, lineHeight:1.4 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {prontos.length>0 && (
        <div style={{ background:"rgba(16,185,129,0.1)", border:"1px solid rgba(16,185,129,0.3)", borderRadius:14, padding:"14px 18px", marginBottom:20, display:"flex", alignItems:"center", justifyContent:"space-between" }}>
          <div>
            <div style={{ color:"#10b981", fontWeight:700, fontSize:14 }}>🔔 {prontos.length} lead{prontos.length>1?"s":""} pronto{prontos.length>1?"s":""} para sessão</div>
            <div style={{ color:"#666", fontSize:12, marginTop:2 }}>IA detectou Preparação ou Ação no TTM</div>
          </div>
          <button onClick={()=>setFiltro("prontos")} style={{ background:"#10b981", color:"#fff", border:"none", borderRadius:8, padding:"7px 14px", fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"'DM Sans',sans-serif" }}>Ver →</button>
        </div>
      )}

      <div style={{ display:"flex", gap:8, marginBottom:18 }}>
        {[["todos","Todos"],["prontos","Prontos"],["novos","Sem diagnóstico"]].map(([val,label])=>(
          <button key={val} onClick={()=>setFiltro(val)} style={{ background:filtro===val?"#fff":"transparent", color:filtro===val?"#0f0f0f":"#555", border:`1px solid ${filtro===val?"#fff":"#333"}`, borderRadius:8, padding:"6px 14px", fontSize:12, fontWeight:500, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", transition:"all 0.15s" }}>{label}</button>
        ))}
      </div>

      {filtrados.length===0 ? (
        <div style={{ textAlign:"center", padding:"48px 0", color:"#444" }}>
          <div style={{ fontSize:32, marginBottom:12 }}>📭</div>
          <div style={{ fontSize:14 }}>Nenhum lead ainda</div>
          <div style={{ fontSize:12, marginTop:4, color:"#333" }}>Os usuários aparecerão aqui após o onboarding</div>
        </div>
      ) : (
        <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
          {filtrados.map(lead=>{
            const pronto = lead.ttm==="Preparação"||lead.ttm==="Ação";
            const pInfo = personaInfo[lead.persona]||personaInfo["Em Transição"];
            return (
              <div key={lead.id} onClick={()=>setSel(lead)}
                style={{ background:"#1a1a1a", borderRadius:14, padding:"16px 18px", border:`1px solid ${pronto?"rgba(16,185,129,0.4)":"#222"}`, cursor:"pointer", transition:"all 0.2s" }}
                onMouseEnter={e=>e.currentTarget.style.background="#222"}
                onMouseLeave={e=>e.currentTarget.style.background="#1a1a1a"}>
                <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:10 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                    <div style={{ width:38, height:38, borderRadius:"50%", background:`hsl(${lead.nome?.charCodeAt(0)*7%360},40%,25%)`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:16, fontWeight:700, color:`hsl(${lead.nome?.charCodeAt(0)*7%360},60%,70%)`, flexShrink:0 }}>
                      {lead.nome?.charAt(0)||"?"}
                    </div>
                    <div>
                      <div style={{ fontWeight:700, fontSize:15, color:"#fff" }}>{lead.nome||"—"}</div>
                      <div style={{ fontSize:12, color:"#555" }}>{lead.idade} anos · {lead.cidade}/{lead.estado} · {timeAgo(lead.ts)}</div>
                    </div>
                  </div>
                  {pronto && <div style={{ background:"rgba(16,185,129,0.2)", color:"#10b981", fontSize:10, fontWeight:800, padding:"3px 10px", borderRadius:20 }}>PRONTO</div>}
                </div>
                <div style={{ fontSize:13, color:"#666", marginBottom:8 }}>{lead.profissao} · {lead.estadoCivil}</div>
                {lead.persona && (
                  <div style={{ display:"inline-flex", alignItems:"center", gap:6, background:pInfo.bg, borderRadius:20, padding:"3px 10px", marginBottom:8, border:`1px solid ${pInfo.border}` }}>
                    <span style={{ fontSize:12 }}>{pInfo.icone}</span>
                    <span style={{ fontSize:11, color:pInfo.cor, fontWeight:600 }}>{lead.persona}</span>
                  </div>
                )}
                {lead.resumo && <div style={{ fontSize:13, color:"#888", fontStyle:"italic", marginBottom:8 }}>"{lead.resumo}"</div>}
                <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
                  {lead.ttm && (()=>{ const [bg,cor]=ttmColor(lead.ttm); return <span style={{ background:bg+"22", color:cor, fontSize:11, fontWeight:600, padding:"3px 10px", borderRadius:20 }}>{lead.ttm}</span>; })()}
                  {lead.autoeficacia && <span style={{ background:"rgba(255,255,255,0.05)", color:eficaciaColor(lead.autoeficacia), fontSize:11, fontWeight:600, padding:"3px 10px", borderRadius:20 }}>Autoef. {lead.autoeficacia}/10</span>}
                  {(lead.vieses||[]).slice(0,2).map(v=><span key={v} style={{ background:"rgba(239,68,68,0.1)", color:"#ef4444", fontSize:11, padding:"3px 10px", borderRadius:20 }}>{v}</span>)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── COACH: DETALHE ────────────────────────────────────────────────────────
function CoachDetalhe({ lead, onBack }) {
  const [bg, color] = ttmColor(lead.ttm||"Contemplação");
  const pInfo = personaInfo[lead.persona]||personaInfo["Em Transição"];

  return (
    <div style={{ minHeight:"100vh", background:"#0f0f0f", fontFamily:"'DM Sans',sans-serif", padding:"20px 20px 40px" }}>
      <button onClick={onBack} style={{ background:"none", border:"none", cursor:"pointer", color:"#555", fontSize:14, display:"flex", alignItems:"center", gap:6, marginBottom:20, fontFamily:"'DM Sans',sans-serif", padding:0 }}>← Voltar</button>

      <div style={{ background:"#1a1a1a", borderRadius:16, padding:"20px", marginBottom:16, border:"1px solid #222" }}>
        <div style={{ display:"flex", alignItems:"center", gap:14, marginBottom:16 }}>
          <div style={{ width:52, height:52, borderRadius:"50%", background:`hsl(${lead.nome?.charCodeAt(0)*7%360},40%,25%)`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:20, fontWeight:700, color:`hsl(${lead.nome?.charCodeAt(0)*7%360},60%,70%)` }}>
            {lead.nome?.charAt(0)||"?"}
          </div>
          <div>
            <div style={{ fontSize:20, fontWeight:700, color:"#fff" }}>{lead.nome}</div>
            <div style={{ fontSize:13, color:"#555" }}>{lead.idade} anos · {lead.profissao} · {lead.cidade}/{lead.estado}</div>
          </div>
        </div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
          {[["📧 Email",lead.email],["📱 WhatsApp",lead.whatsapp],["💛 Estado civil",lead.estadoCivil],["🐾 Pet",lead.pet]].map(([l,v])=>(
            <div key={l} style={{ background:"#111", borderRadius:10, padding:"10px 12px" }}>
              <div style={{ fontSize:11, color:"#444", marginBottom:3 }}>{l}</div>
              <div style={{ fontSize:13, color:"#ccc", fontWeight:500 }}>{v||"—"}</div>
            </div>
          ))}
        </div>
      </div>

      {lead.persona && (
        <div style={{ background:pInfo.bg, borderRadius:16, padding:"16px 20px", marginBottom:16, border:`1px solid ${pInfo.border}` }}>
          <div style={{ fontSize:11, color:"#555", fontWeight:700, letterSpacing:"0.08em", marginBottom:8 }}>PERFIL DE USUÁRIO</div>
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <span style={{ fontSize:24 }}>{pInfo.icone}</span>
            <div>
              <div style={{ fontSize:16, fontWeight:700, color:pInfo.cor }}>{lead.persona}</div>
              <div style={{ fontSize:12, color:"#888", marginTop:2 }}>{pInfo.desc}</div>
            </div>
          </div>
        </div>
      )}

      <div style={{ background:"#1a1a1a", borderRadius:16, padding:"20px", marginBottom:16, border:"1px solid #222" }}>
        <div style={{ fontSize:12, color:"#444", letterSpacing:"0.08em", marginBottom:16, fontWeight:700 }}>DIAGNÓSTICO COGNITIVO</div>

        {lead.casve && (
          <div style={{ marginBottom:16 }}>
            <div style={{ fontSize:11, color:"#444", marginBottom:6 }}>ETAPA CASVE</div>
            <span style={{ background:"rgba(59,130,246,0.15)", color:"#3b82f6", fontSize:13, fontWeight:700, padding:"5px 14px", borderRadius:20 }}>{lead.casve} — {casveInfo[lead.casve]?.label||lead.casve}</span>
          </div>
        )}

        <div style={{ marginBottom:16 }}>
          <div style={{ fontSize:11, color:"#444", marginBottom:6 }}>ESTÁGIO TTM</div>
          <span style={{ background:bg+"22", color, fontSize:13, fontWeight:700, padding:"5px 14px", borderRadius:20 }}>{lead.ttm||"Não detectado"}</span>
          <div style={{ fontSize:12, color:"#555", marginTop:6, lineHeight:1.6 }}>
            {lead.ttm==="Preparação"&&"✦ Pronto para agir. Momento ideal para sessão."}
            {lead.ttm==="Ação"&&"✦ Mudança ativa. Alto engajamento."}
            {lead.ttm==="Contemplação"&&"Ambivalente. Não pressionar — usar decisional balance."}
            {lead.ttm==="Pré-contemplação"&&"Ainda não percebe necessidade. Criar consciência gentilmente."}
          </div>
        </div>

        {lead.autoeficacia && (
          <div style={{ marginBottom:16 }}>
            <div style={{ fontSize:11, color:"#444", marginBottom:8 }}>AUTOEFICÁCIA DE CARREIRA</div>
            <div style={{ display:"flex", alignItems:"center", gap:10 }}>
              <div style={{ flex:1, height:6, background:"#222", borderRadius:99, overflow:"hidden" }}>
                <div style={{ width:`${(lead.autoeficacia/10)*100}%`, height:"100%", background:eficaciaColor(lead.autoeficacia), borderRadius:99 }} />
              </div>
              <span style={{ fontSize:14, fontWeight:700, color:eficaciaColor(lead.autoeficacia), minWidth:32 }}>{lead.autoeficacia}/10</span>
            </div>
          </div>
        )}

        {lead.vieses?.length>0 && (
          <div style={{ marginBottom:16 }}>
            <div style={{ fontSize:11, color:"#444", marginBottom:8 }}>VIESES DOMINANTES</div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
              {lead.vieses.map(v=><span key={v} style={{ background:"rgba(239,68,68,0.1)", color:"#ef4444", fontSize:12, padding:"4px 12px", borderRadius:20 }}>{v}</span>)}
            </div>
          </div>
        )}

        {lead["4cs"] && (
          <div>
            <div style={{ fontSize:11, color:"#444", marginBottom:8 }}>CAREER ADAPTABILITY — 4Cs</div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
              {Object.entries(lead["4cs"]).map(([key,val])=>(
                <div key={key} style={{ background:"#111", borderRadius:10, padding:"10px 12px" }}>
                  <div style={{ fontSize:11, color:"#444", marginBottom:4, textTransform:"capitalize" }}>{key}</div>
                  <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                    <div style={{ flex:1, height:4, background:"#222", borderRadius:99, overflow:"hidden" }}>
                      <div style={{ width:`${(val/10)*100}%`, height:"100%", background:"#7B2D8B", borderRadius:99 }} />
                    </div>
                    <span style={{ fontSize:12, color:"#888", minWidth:20 }}>{val}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {lead.resumo && (
        <div style={{ background:"#1a1a1a", borderRadius:16, padding:"20px", marginBottom:16, border:"1px solid #222" }}>
          <div style={{ fontSize:12, color:"#444", letterSpacing:"0.08em", marginBottom:10, fontWeight:700 }}>RESUMO DA CONVERSA</div>
          <p style={{ fontSize:14, color:"#999", lineHeight:1.7, margin:0, fontStyle:"italic" }}>"{lead.resumo}"</p>
          <div style={{ fontSize:11, color:"#333", marginTop:10 }}>
            {lead.autorizouCompartilhamento===true&&"✓ Usuário autorizou compartilhamento"}
            {lead.autorizouCompartilhamento===false&&"✗ Usuário não autorizou compartilhamento"}
          </div>
        </div>
      )}

      {(lead.ttm==="Preparação"||lead.ttm==="Ação") && (
        <div style={{ background:"rgba(16,185,129,0.08)", borderRadius:16, padding:"20px", border:"1px solid rgba(16,185,129,0.2)" }}>
          <div style={{ color:"#10b981", fontWeight:700, fontSize:14, marginBottom:4 }}>✦ {lead.nome} está pronto para sessão</div>
          <div style={{ color:"#666", fontSize:12, marginBottom:14 }}>Entre em contato para confirmar o agendamento</div>
          <div style={{ display:"flex", gap:10 }}>
            {lead.whatsapp && (
              <button onClick={()=>window.open(`https://wa.me/55${lead.whatsapp.replace(/\D/g,"")}?text=Oi ${lead.nome}! Aqui é o ${CONFIG.coachNome} da DECA. Vi que você está pronto para dar o próximo passo na sua carreira. Podemos marcar nossa sessão?`,"_blank")}
                style={{ flex:2, padding:"13px", borderRadius:12, border:"none", background:"#25D366", color:"#fff", fontSize:14, fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", display:"flex", alignItems:"center", justifyContent:"center", gap:6 }}>
                💬 WhatsApp
              </button>
            )}
            {lead.email && (
              <button onClick={()=>window.open(`mailto:${lead.email}?subject=Sua sessão na DECA, ${lead.nome}&body=Oi ${lead.nome}! Sou o ${CONFIG.coachNome}, coach da DECA. Vamos agendar nossa sessão?`)}
                style={{ flex:1, padding:"13px", borderRadius:12, border:"1px solid #333", background:"transparent", color:"#999", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"'DM Sans',sans-serif" }}>
                📧 Email
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── APP PRINCIPAL ─────────────────────────────────────────────────────────
export default function App() {
  const [screen, setScreen] = useState("splash");
  const [stepIndex, setStepIndex] = useState(0);
  const [coachLogado, setCoachLogado] = useState(false);
  const [mostrarCoach, setMostrarCoach] = useState(false);
  const [logoClicks, setLogoClicks] = useState(0);
  const [user, setUser] = useState({
    id:"u_"+Date.now(), nome:"", idade:"", profissao:"", cidade:"", estado:"",
    estadoCivil:"", email:"", whatsapp:"", pet:"", cognitivo:null
  });

  const handleLogoClick = () => {
    const next = logoClicks+1;
    setLogoClicks(next);
    if (next>=5) { setMostrarCoach(true); setLogoClicks(0); }
  };

  const handleStep = (data) => {
    const updated = {...user,...data};
    setUser(updated);
    if (stepIndex<STEPS.length-1) { setStepIndex(i=>i+1); }
    else { saveLead(updated); setScreen("chat"); }
  };

  if (mostrarCoach) {
    if (!coachLogado) return <CoachLogin onLogin={()=>setCoachLogado(true)} />;
    return <CoachDashboard />;
  }

  return (
    <div style={{ maxWidth:480, margin:"0 auto", height:"100vh", overflow:"hidden" }}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      {process.env.NODE_ENV==="development" && (
  <div style={{ position:"fixed", bottom:10, right:10, zIndex:9999, display:"flex", flexDirection:"column", gap:6 }}>
    {["chat","handoff","diagnostico","planos"].map(s=>(
      <button key={s} onClick={()=>setScreen(s)} style={{ padding:"6px 10px", borderRadius:8, border:"none", background:"rgba(123,45,139,0.8)", color:"#fff", fontSize:11, fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif" }}>{s}</button>
    ))}
  </div>
)}
      {screen==="splash" && <Splash onStart={()=>setScreen("lgpd")} onLogoClick={handleLogoClick} />}
      {screen==="lgpd"       && <Consentimento onAceitar={()=>setScreen("onboarding")} />}
      {screen==="onboarding" && <Step key={STEPS[stepIndex].id} step={STEPS[stepIndex]} user={user} onNext={handleStep} stepIndex={stepIndex} total={STEPS.length} />}
      {screen==="chat"       && <Chat user={user} onHandoff={()=>setScreen("handoff")} onSetCognitivo={(cog)=>setUser(prev=>({...prev,cognitivo:cog}))} />}
      {screen==="handoff"    && <Handoff user={user} onVerDiagnostico={()=>setScreen("diagnostico")} />}
      {screen==="diagnostico"&& <Diagnostico user={user} onVerPlanos={()=>setScreen("planos")} />}
      {screen==="planos"     && <Planos user={user} />}
    </div>
  );
}

// ─── SPLASH ────────────────────────────────────────────────────────────────
function Splash({ onStart, onLogoClick }) {
  const [v, setV] = useState(false);
  useEffect(()=>{ setTimeout(()=>setV(true),80); },[]);

  return (
    <div style={{ height:"100vh", background:"#7B2D8B", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:"0 28px", fontFamily:"'DM Sans',sans-serif", opacity:v?1:0, transition:"opacity 0.6s" }}>
      <div style={{ textAlign:"center", marginBottom:64, transform:v?"translateY(0)":"translateY(20px)", transition:"transform 0.7s ease 0.1s" }}>
        <div onClick={onLogoClick} style={{ fontSize:58, fontWeight:800, letterSpacing:"-3px", color:"#fff", marginBottom:10, lineHeight:1, cursor:"default", userSelect:"none" }}>deca</div>
        <div style={{ color:"rgba(255,255,255,0.5)", fontSize:16 }}>sua carreira, do seu jeito</div>
      </div>
      <div style={{ width:"100%", maxWidth:360, transform:v?"translateY(0)":"translateY(20px)", transition:"transform 0.7s ease 0.25s" }}>
        <button onClick={onStart} style={{ width:"100%", padding:"18px", borderRadius:16, background:"#fff", border:"none", color:"#7B2D8B", fontSize:17, fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", letterSpacing:"-0.3px", boxShadow:"0 4px 32px rgba(0,0,0,0.25)", marginBottom:14, transition:"transform 0.15s" }}
          onMouseEnter={e=>e.currentTarget.style.transform="scale(1.02)"} onMouseLeave={e=>e.currentTarget.style.transform="scale(1)"}>
          Criar minha conta
        </button>
        <button style={{ width:"100%", padding:"17px", borderRadius:16, background:"transparent", border:"1.5px solid rgba(255,255,255,0.25)", color:"rgba(255,255,255,0.75)", fontSize:16, fontWeight:600, cursor:"pointer", fontFamily:"'DM Sans',sans-serif" }}>
          Já tenho conta
        </button>
        <p style={{ textAlign:"center", color:"rgba(255,255,255,0.3)", fontSize:12, marginTop:20, lineHeight:1.6 }}>
          Gratuito para começar · Seus dados são seus
        </p>
      </div>
    </div>
  );
}
