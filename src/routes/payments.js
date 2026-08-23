const express = require('express');
const rateLimit = require('express-rate-limit');

const asaasService = require('../services/asaasService');
const { translateAsaasError } = require('../utils/errorTranslator');
const { luhnCheck, isValidExpiry, isValidDocument, onlyDigits } = require('../utils/validators');

const router = express.Router();

// Limita tentativas por IP para dificultar ataques de força bruta / card testing.
const validateCardLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: 'ERROR', message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' },
});

const VALIDATION_CHARGE_VALUE = Number(process.env.CARD_VALIDATION_CHARGE_VALUE || 1.0);

/**
 * POST /api/payments/validate-card
 * Body: { holderName, cardNumber, expiryMonth, expiryYear, cvv, cpfCnpj, email? }
 *
 * Orquestra:
 *  1) findOrCreateCustomer  -> POST /v3/customers
 *  2) tokenizeCreditCard    -> POST /v3/creditCard/tokenize
 *  3) chargeWithToken       -> POST /v3/payments
 *
 * Responde SEMPRE com uma mensagem amigável — nunca com o payload cru do Asaas.
 */
router.post('/validate-card', validateCardLimiter, async (req, res) => {
  const { holderName, cardNumber, expiryMonth, expiryYear, cvv, cpfCnpj, email } = req.body || {};

  // ---- Validação de entrada (defesa em profundidade; front-end já validou) ----
  const errors = [];
  if (!holderName || holderName.trim().length < 3) errors.push('Nome do titular inválido.');
  if (!luhnCheck(cardNumber)) errors.push('Número de cartão inválido.');
  if (!isValidExpiry(expiryMonth, expiryYear)) errors.push('Data de validade inválida ou cartão vencido.');
  if (!cvv || !/^\d{3,4}$/.test(cvv)) errors.push('CVV inválido.');
  if (!isValidDocument(cpfCnpj)) errors.push('CPF/CNPJ inválido.');

  if (errors.length > 0) {
    return res.status(422).json({ status: 'DATA_ERROR', message: errors[0] });
  }

  // IP do titular, exigido pelo Asaas para análise antifraude.
  const remoteIp = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

  try {
    // Passo 1 — cliente
    const customer = await asaasService.findOrCreateCustomer({
      name: holderName,
      cpfCnpj: onlyDigits(cpfCnpj),
      email,
    });

    // Passo 2 — tokenização (dados sensíveis trafegam só até aqui)
    const tokenized = await asaasService.tokenizeCreditCard({
      customerId: customer.id,
      holderName,
      cardNumber: onlyDigits(cardNumber),
      expiryMonth: String(expiryMonth).padStart(2, '0'),
      expiryYear: String(expiryYear),
      cvv,
      remoteIp,
      holderInfo: {
        name: holderName,
        cpfCnpj: onlyDigits(cpfCnpj),
        email: email || undefined,
      },
    });

    // Passo 3 — cobrança de validação de baixo valor, usando apenas o token
    const payment = await asaasService.chargeWithToken({
      customerId: customer.id,
      creditCardToken: tokenized.creditCardToken,
      value: VALIDATION_CHARGE_VALUE,
      description: 'Validação de cartão',
      remoteIp,
    });

    const approved = ['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH'].includes(payment.status);

    // PCI-DSS: persistimos apenas metadados não sensíveis, nunca o cartão ou o CVV.
    // Ex.: await CardOnFile.create({
    //   customerId: customer.id,
    //   asaasPaymentId: payment.id,
    //   creditCardToken: tokenized.creditCardToken,
    //   last4: tokenized.creditCardNumber,
    //   brand: tokenized.creditCardBrand,
    // });

    return res.json({
      status: approved ? 'APPROVED' : 'DECLINED',
      message: approved
        ? 'Cartão aprovado com sucesso.'
        : 'O cartão foi recusado. Tente outro cartão.',
    });
  } catch (error) {
    const translated = translateAsaasError(error);

    // Log interno detalhado (sem dados sensíveis de cartão) para investigação.
    console.error('[asaas] falha na validação de cartão', {
      status: error?.response?.status,
      asaasErrors: error?.response?.data?.errors,
    });

    return res.status(error?.response?.status === 400 ? 402 : 502).json(translated);
  }
});

module.exports = router;
