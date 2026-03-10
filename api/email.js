export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();

  const { user, cog } = req.body;

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.RESEND_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: "DECA <onboarding@resend.dev>",
        to: ["wiltonafa@gmail.com"],
        subject: `🔔 Novo lead DECA — ${user.nome} (${cog?.ttm || "sem diagnóstico"})`,
        html: `
          <div style="font-family:'Helvetica Neue',sans-serif;max-width:600px;margin:0 auto;background:#0a0a0a;color:#fff;border-radius:16px;overflow:hidden">
            <div style="background:#7B2D8B;padding:28px 32px">
              <div style="font-size:28px;font-weight:800;letter-spacing:-2px;margin-bottom:4px">deca</div>
              <div style="font-size:14px;opacity:0.7">Novo lead qualificado pela IA</div>
            </div>

            <div style="padding:28px 32px">

              <div style="background:#111;border-radius:12px;padding:20px;margin-bottom:16px;border:1px solid #222">
                <div style="font-size:11px;color:#555;font-weight:700;letter-spacing:0.08em;margin-bottom:12px">DADOS DO USUÁRIO</div>
                <table style="width:100%;border-collapse:collapse">
                  ${[
                    ["Nome", user.nome],
                    ["Idade", `${user.idade} anos`],
                    ["Profissão", user.profissao],
                    ["Localização", `${user.cidade}/${user.estado}`],
                    ["Estado civil", user.estadoCivil],
                    ["Email", user.email],
                    ["WhatsApp", user.whatsapp],
                    ["Pet", user.pet]
                  ].map(([l,v]) => `
                    <tr>
                      <td style="padding:6px 0;font-size:12px;color:#555;width:40%">${l}</td>
                      <td style="padding:6px 0;font-size:13px;color:#ccc;font-weight:600">${v || "—"}</td>
                    </tr>
                  `).join("")}
                </table>
              </div>

              ${cog ? `
              <div style="background:rgba(123,45,139,0.15);border-radius:12px;padding:20px;margin-bottom:16px;border:1px solid rgba(123,45,139,0.3)">
                <div style="font-size:11px;color:#7B2D8B;font-weight:700;letter-spacing:0.08em;margin-bottom:12px">✦ DIAGNÓSTICO COGNITIVO</div>

                ${cog.resumo ? `<div style="font-size:14px;color:#ccc;line-height:1.7;font-style:italic;margin-bottom:16px">"${cog.resumo}"</div>` : ""}

                <table style="width:100%;border-collapse:collapse">
                  ${[
                    ["Persona", cog.persona || "—"],
                    ["Estágio TTM", cog.ttm || "—"],
                    ["Etapa CASVE", cog.casve || "—"],
                    ["Autoeficácia", cog.autoeficacia ? `${cog.autoeficacia}/10` : "—"],
                    ["Vieses", (cog.vieses||[]).join(", ") || "—"],
                    ["4Cs", cog["4cs"] ? `Concern ${cog["4cs"].concern} · Control ${cog["4cs"].control} · Curiosity ${cog["4cs"].curiosity} · Confidence ${cog["4cs"].confidence}` : "—"]
                  ].map(([l,v]) => `
                    <tr>
                      <td style="padding:6px 0;font-size:12px;color:#555;width:40%">${l}</td>
                      <td style="padding:6px 0;font-size:13px;color:#ccc;font-weight:600">${v}</td>
                    </tr>
                  `).join("")}
                </table>
              </div>

              ${(cog.ttm === "Preparação" || cog.ttm === "Ação") ? `
              <div style="background:rgba(16,185,129,0.1);border-radius:12px;padding:16px 20px;margin-bottom:16px;border:1px solid rgba(16,185,129,0.3)">
                <div style="color:#10b981;font-weight:700;font-size:14px;margin-bottom:8px">✦ ${user.nome} está PRONTO para sessão</div>
                <div style="color:#666;font-size:12px;margin-bottom:12px">A IA detectou estágio ${cog.ttm} no TTM — momento ideal para contato.</div>
                ${user.whatsapp ? `<a href="https://wa.me/55${user.whatsapp.replace(/\D/g,"")}?text=Oi ${user.nome}! Aqui é o Wilton da DECA. Vi que você está pronto para o próximo passo. Podemos marcar nossa sessão?" style="display:inline-block;background:#25D366;color:#fff;padding:10px 20px;border-radius:10px;font-size:13px;font-weight:700;text-decoration:none">💬 Abrir WhatsApp</a>` : ""}
              </div>
              ` : ""}
              ` : ""}

              <div style="font-size:11px;color:#333;margin-top:20px;padding-top:16px;border-top:1px solid #1a1a1a">
                Lead gerado em ${new Date().toLocaleString("pt-BR")} · Plataforma DECA
              </div>
            </div>
          </div>
        `
      })
    });

    const data = await response.json();
    res.status(200).json({ ok: true, data });
  } catch (err) {
    console.error("Erro ao enviar email:", err);
    res.status(500).json({ error: "Erro ao enviar email" });
  }
}
