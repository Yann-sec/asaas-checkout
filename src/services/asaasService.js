const axios = require('axios');

const ASAAS_BASE_URL = process.env.ASAAS_ENV === 'production'
  ? 'https://api.asaas.com/v3'
  : 'https://sandbox.asaas.com/api/v3';

const client = axios.create({
  baseURL: ASAAS_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    access_token: process.env.ASAAS_API_KEY,
  },
  timeout: 15000,
});

/**
 * Passo 1 — Busca um cliente existente pelo CPF/CNPJ ou cria um novo.
 * https://docs.asaas.com/reference/criar-novo-cliente
 */
async function findOrCreateCustomer({ name, cpfCnpj, email }) {
  const existing = await client.get('/customers', { params: { cpfCnpj } });

  if (existing.data?.data?.length > 0) {
    return existing.data.data[0];
  }

  const { data } = await client.post('/customers', {
    name,
    cpfCnpj,
    email: email || undefined,
  });

  return data;
}

/**
 * Passo 2 — Tokeniza o cartão. Os dados sensíveis (número, CVV) trafegam
 * apenas nesta chamada servidor-a-servidor e nunca são persistidos localmente.
 * https://docs.asaas.com/reference/tokenizar-cartao-de-credito
 */
async function tokenizeCreditCard({ customerId, holderName, cardNumber, expiryMonth, expiryYear, cvv, remoteIp, holderInfo }) {
  const { data } = await client.post('/creditCard/tokenize', {
    customer: customerId,
    creditCard: {
      holderName,
      number: cardNumber,
      expiryMonth,
      expiryYear,
      ccv: cvv,
    },
    creditCardHolderInfo: holderInfo,
    remoteIp,
  });

  return data; // { creditCardNumber (últimos 4 dígitos), creditCardBrand, creditCardToken }
}

/**
 * Passo 3 — Executa uma cobrança de baixo valor para validar o cartão,
 * usando exclusivamente o token gerado no passo anterior.
 * https://docs.asaas.com/reference/criar-nova-cobranca
 */
async function chargeWithToken({ customerId, creditCardToken, value, description, remoteIp }) {
  const { data } = await client.post('/payments', {
    customer: customerId,
    billingType: 'CREDIT_CARD',
    value,
    dueDate: new Date().toISOString().slice(0, 10),
    description,
    creditCardToken,
    remoteIp,
  });

  return data;
}

module.exports = {
  findOrCreateCustomer,
  tokenizeCreditCard,
  chargeWithToken,
};
