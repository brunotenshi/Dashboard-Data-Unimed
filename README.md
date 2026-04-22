# Dashboard Métricas Unimed Uberlândia

Dashboard privado do app Beneficiário Unimed Uberlândia, hospedado na Vercel com autenticação por **magic link** e **allowlist de emails**.

## Arquitetura de segurança

| Camada | Controle |
|---|---|
| Transporte | HTTPS + HSTS preload (63M seg) — Vercel gerencia TLS |
| Headers | CSP, X-Frame-Options=DENY, Referrer-Policy=no-referrer, Permissions-Policy restritiva |
| Acesso | Edge Middleware fail-closed (`middleware.ts`) |
| Identidade | Email allowlist (env var `ALLOWED_EMAILS`) |
| Autenticação | Magic link JWT HS256, TTL 15 min, nonce single-use (Vercel KV) |
| Sessão | Cookie `umd_session` HttpOnly + Secure + SameSite=Strict, TTL 8h |
| Anti brute-force | Rate limit 5 req/hora por IP (Vercel KV) |
| Segredos | 100% em env vars — zero hardcode (organization rule #4) |
| Auditoria | Logs mascarados (`b***@domain`) — organization rule #4 |

## Setup local

```bash
npm install
cp .env.example .env
# Editar .env com os valores reais (NUNCA commitar)
npm run test        # roda testes TDD (Vitest)
npm run typecheck   # valida tipos
npm run dev         # inicia vercel dev em http://localhost:3000
```

## Deploy inicial na Vercel

1. **Criar projeto na Vercel**
   ```bash
   npx vercel link
   ```

2. **Criar Vercel KV** (Dashboard → Storage → Create Database → KV)
   - A Vercel injeta automaticamente `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `KV_REST_API_READ_ONLY_TOKEN`.

3. **Configurar variáveis de ambiente** (Dashboard → Project → Settings → Environment Variables)

   | Variável | Como gerar | Ambiente |
   |---|---|---|
   | `JWT_SECRET` | `openssl rand -base64 64` | Production, Preview |
   | `RESEND_API_KEY` | https://resend.com/api-keys | Production, Preview |
   | `MAIL_FROM` | Email verificado no Resend | Production, Preview |
   | `ALLOWED_EMAILS` | CSV de emails autorizados | Production, Preview |
   | `APP_URL` | URL pública da Vercel ou domínio custom | Production, Preview |

4. **Configurar domínio de envio no Resend**
   - Adicionar registros DNS (SPF, DKIM) em `unimeduberlandia.coop.br` para que `MAIL_FROM` não caia em spam.

5. **Deploy**
   ```bash
   npm run deploy
   ```

6. **Smoke test pós-deploy**
   - Acessar `/` → deve redirecionar para `/login`.
   - Enviar email válido → verificar inbox.
   - Clicar no link → deve entrar no dashboard.
   - Tentar reusar o mesmo link → deve redirecionar para `/login?error=replay`.
   - `curl -I https://<url>/` → verificar headers de segurança (CSP, HSTS etc.).

## Estrutura

```
.
├── api/auth/
│   ├── request-link.ts   POST — valida email e envia magic link
│   ├── verify.ts         GET  — consome nonce e emite sessão
│   └── logout.ts         POST — limpa cookie
├── lib/
│   ├── allowlist.ts      Valida email contra ALLOWED_EMAILS
│   ├── jwt.ts            Sign/verify com jose (HS256)
│   ├── rate-limit.ts     Fixed-window, DIP-friendly
│   ├── kv-store.ts       Adapter de Vercel KV (prod)
│   └── email.ts          Envio via Resend
├── public/
│   ├── index.html        Dashboard (protegido pelo middleware)
│   ├── login.html        Tela de login
│   └── logo-unimed.svg   Logo oficial
├── __tests__/
│   ├── allowlist.test.ts
│   ├── jwt.test.ts
│   └── rate-limit.test.ts
├── middleware.ts         Edge middleware (Next.js-compatible)
├── vercel.json           Security headers + rewrites
├── .env.example          Template (sem valores reais)
├── memory.md             Decisões e débitos técnicos
└── package.json
```

## Conformidade

- **OWASP A01** (Broken Access Control): middleware fail-closed, allowlist, nonce single-use
- **OWASP A02** (Cryptographic Failures): JWT HS256 com secret ≥32 bytes, TTL curto
- **OWASP A03** (Injection): validação regex de email, `jose` com algorithms explícito
- **OWASP A04** (Insecure Design): rate limit + nonce + audience claim
- **OWASP A05** (Security Misconfiguration): headers de segurança, `.env` no `.gitignore`
- **OWASP A07** (Auth Failures): passwordless, sessão expira em 8h, logout limpo
- **Regra org #1**: zero `$_GET/POST` direto, toda entrada passa por validação centralizada
- **Regra org #2**: TDD aplicado em `lib/` (ver `__tests__/`). Débito D-01 para handlers.
- **Regra org #3**: SOLID — SRP por módulo, DIP no rate-limit, OCP na allowlist.
- **Regra org #4**: zero credenciais hardcoded; emails mascarados em logs.
- **Regra org #5**: débitos técnicos registrados em `memory.md`.

## Rotação de segredos

Rotacionar `JWT_SECRET` a cada 90 dias:
1. Gerar novo secret.
2. Atualizar env var no Vercel.
3. Redeploy.
4. Todas as sessões e magic links em circulação ficam inválidos — usuários logam novamente.
