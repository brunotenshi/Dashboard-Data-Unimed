# Memory — Unimed Métricas Dashboard (Vercel)

> Registro obrigatório de decisões e débitos técnicos (organization rule #5).
> Todo item aqui deve ter: framework afetado, risco, prazo sugerido.

## Decisões de arquitetura

- **2026-04-22 — Hospedagem na Vercel** (escolha do usuário, `baferreira@unimeduberlandia.coop.br`)
  - Stack: static `public/` + Edge middleware + serverless functions (Node 20 runtime).
  - Autenticação: magic link (passwordless) com JWT HS256, cookie httpOnly/Secure/SameSite=Strict.
  - Rate limit e nonce de single-use via Vercel KV.
  - Headers de segurança configurados em `vercel.json` (CSP, HSTS, X-Frame-Options=DENY, Referrer-Policy=no-referrer, Permissions-Policy restritiva).

- **2026-04-22 — TDD aplicado**
  - Testes de `allowlist`, `jwt` e `rate-limit` escritos **antes** da implementação (organization rule #2).
  - Arquivos: `__tests__/allowlist.test.ts`, `__tests__/jwt.test.ts`, `__tests__/rate-limit.test.ts`.
  - Endpoints serverless (`api/auth/*`) **ainda não têm testes unitários** — ver débito D-01.

## Débitos técnicos

### D-01 — Testes unitários dos endpoints `api/auth/*`
- **Descrição:** Os serverless functions (`request-link`, `verify`, `logout`) ainda não têm cobertura de teste. TDD foi aplicado apenas às libs puras (allowlist, jwt, rate-limit). Endpoints precisam de mocks de VercelRequest/Response e do KV.
- **Framework afetado:** organization rule #2 (TDD obrigatório para código novo).
- **Risco:** Médio — libs críticas estão cobertas; handlers são casca fina sobre elas.
- **Prazo sugerido:** 30 dias (próximo sprint).

### D-02 — Magic link em vez de SSO corporativo Unimed
- **Descrição:** Auth escolhida por simplicidade e independência do IdP interno da Unimed. Não há federação com AD/Azure AD.
- **Framework afetado:** OWASP A07 (Identification and Authentication Failures) — mitigado, mas não ideal.
- **Risco:** Médio — magic link é seguro (15 min TTL, nonce single-use, rate limit) mas cria uma superfície paralela de identidade.
- **Prazo sugerido:** Avaliar migração para SSO se usuários autorizados > 20 ou em até 90 dias.

### D-03 — Allowlist em variável de ambiente (CSV)
- **Descrição:** Lista de emails vive em `ALLOWED_EMAILS` (Vercel env var) em vez de um cadastro centralizado de IAM.
- **Framework afetado:** OWASP A01 (Broken Access Control) — mitigado, mas sem audit trail.
- **Risco:** Baixo — aceitável para MVP fechado com <10 usuários.
- **Prazo sugerido:** 120 dias se o dashboard crescer em escopo/usuários.

### D-04 — Ausência de MFA
- **Descrição:** Magic link por email já é passwordless, mas não há segundo fator após clicar no link.
- **Framework afetado:** OWASP A07.
- **Risco:** Baixo — TTL curto + nonce single-use + cookie Secure/HttpOnly/SameSite=Strict mitigam a maior parte do vetor. Email comprometido é o ponto fraco.
- **Prazo sugerido:** Reavaliar quando migrar para SSO (D-02).

### D-05 — Logs do Vercel podem conter IPs e cabeçalhos
- **Descrição:** Emails são mascarados no código (`maskEmail`), mas IPs e `x-forwarded-for` aparecem nos logs padrão da Vercel.
- **Framework afetado:** LGPD (dado pessoal = IP).
- **Risco:** Baixo — logs são retidos por 30 dias na Vercel e acesso é restrito ao time.
- **Prazo sugerido:** Documentar política de retenção em 60 dias.

### D-06 — CSP permite `'unsafe-inline'` para scripts
- **Descrição:** O dashboard atual (`public/index.html`) usa `<script>` inline para Chart.js e handlers. CSP foi afrouxada para `script-src 'self' 'unsafe-inline'` para não quebrar o dashboard.
- **Framework afetado:** OWASP A03 (Injection — XSS via script inline).
- **Risco:** Baixo (conteúdo 100% estático, sem input do usuário renderizado), mas idealmente deveria ser `script-src 'self' 'nonce-...'`.
- **Prazo sugerido:** Refatorar scripts para arquivos externos + nonce em 60 dias.

## Próximos passos sugeridos

1. Após o primeiro deploy, monitorar logs por 7 dias para validar rate limit.
2. Configurar domínio próprio (ex: `metricas.unimeduberlandia.coop.br`) com DNS + SSL gerenciado pela Vercel.
3. Criar runbook de rotação de `JWT_SECRET` (recomendado a cada 90 dias).
4. Resolver D-01 e D-06 no próximo sprint.
