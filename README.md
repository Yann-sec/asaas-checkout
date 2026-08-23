# Checkout de Cartão — Integração Asaas API v3

Stack: **Node.js + Express** (back-end) / HTML+CSS+JS puro (front-end).

## Estrutura

```
asaas-checkout/
├── public/
│   └── checkout.html        # Formulário de pagamento
├── src/
│   ├── routes/payments.js   # Endpoint POST /api/payments/validate-card
│   ├── services/asaasService.js  # Chamadas à API Asaas (customers, tokenize, payments)
│   ├── utils/validators.js       # Luhn, validade, CPF/CNPJ (validação server-side)
│   ├── utils/errorTranslator.js  # Tradução de erros Asaas -> mensagens amigáveis
│   └── server.js
├── .env.example
└── package.json
```

## Como rodar

```bash
npm install
cp .env.example .env   # preencha ASAAS_API_KEY com sua chave de sandbox
npm run dev
```

Abra `http://localhost:3000/checkout.html`.

## Fluxo da integração (conforme documentação Asaas)

1. **`POST /v3/customers`** — busca o cliente pelo CPF/CNPJ; se não existir, cria um novo.
2. **`POST /v3/creditCard/tokenize`** — envia os dados sensíveis do cartão (número, CVV) diretamente ao Asaas em uma chamada servidor-a-servidor, recebendo em troca um `creditCardToken`.
3. **`POST /v3/payments`** — realiza uma cobrança de baixo valor (`CARD_VALIDATION_CHARGE_VALUE`, padrão R$ 1,00) usando **apenas o token**, nunca o número do cartão novamente.

## Pontos de segurança e conformidade PCI-DSS

- **Nunca armazenamos** número completo do cartão nem CVV em banco de dados local — só o `creditCardToken`, os últimos 4 dígitos e a bandeira retornados pelo Asaas (ver comentário em `payments.js`).
- `helmet()` + `Cache-Control: no-store` na rota de pagamento evitam cache/exposição acidental da resposta.
- Rate limiting (`express-rate-limit`) por IP reduz risco de *card testing* (tentativas automatizadas de validar cartões roubados).
- Validação Luhn/validade/CPF-CNPJ é feita **duas vezes**: no front (UX) e no back (defesa em profundidade — nunca confie só no client).
- Erros da API Asaas (`CREDIT_CARD_DECLINED`, `INSUFFICIENT_FUNDS`, `EXPIRED_CREDIT_CARD`, `INVALID_CVC` etc.) são mapeados em `errorTranslator.js` para mensagens genéricas — o payload bruto do Asaas nunca é devolvido ao cliente.
- `express.json({ limit: '20kb' })` limita o tamanho do payload aceito no endpoint.
- Recomendado, além disso: servir o formulário exclusivamente via HTTPS, configurar `ALLOWED_ORIGIN` restrito ao domínio real da loja, e habilitar autenticação/CSRF se o endpoint não for público por definição do seu checkout.

## Importante sobre a "pré-autorização"

O Asaas não expõe uma pré-autorização com captura posterior (auth/capture) como algumas adquirentes internacionais — a cobrança criada em `POST /v3/payments` já é uma cobrança efetiva. Por isso este fluxo usa uma **cobrança de baixo valor** (parametrizável via `CARD_VALIDATION_CHARGE_VALUE`) como estratégia de validação. Se seu modelo de negócio exigir estorno automático após a validação, chame `POST /v3/payments/{id}/refund` logo após confirmar a aprovação.

## Ambientes

| Ambiente   | Base URL                                |
|------------|------------------------------------------|
| Sandbox    | `https://sandbox.asaas.com/api/v3`       |
| Produção   | `https://api.asaas.com/v3`               |

Controlado pela variável `ASAAS_ENV` em `.env`.
