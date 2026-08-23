// Mapeia códigos de recusa/erro do Asaas para mensagens amigáveis.
// Nunca expor ao usuário o payload bruto retornado pela API.
const ERROR_MESSAGES = {
  CREDIT_CARD_DECLINED: 'Seu cartão foi recusado pela operadora. Tente outro cartão ou entre em contato com o banco emissor.',
  INSUFFICIENT_FUNDS: 'O cartão não possui limite suficiente para esta operação.',
  EXPIRED_CREDIT_CARD: 'Este cartão está vencido. Verifique a data de validade.',
  INVALID_CVC: 'O código de segurança (CVV) informado está incorreto.',
  INVALID_CREDIT_CARD: 'Os dados do cartão informado são inválidos.',
  CREDIT_CARD_ERROR: 'Não foi possível processar este cartão no momento.',
  CREDIT_CARD_BLOCKED: 'Este cartão está bloqueado. Entre em contato com o banco emissor.',
  CREDIT_CARD_RESTRICTED: 'Este cartão possui uma restrição e não pôde ser utilizado.',
  CVC_INVALID: 'O código de segurança (CVV) informado está incorreto.',
  DO_NOT_HONOR: 'A operadora do cartão não autorizou a transação.',
  INVALID_TRANSACTION: 'Não foi possível concluir esta transação com os dados informados.',
  INVALID_NUMBER: 'O número do cartão informado é inválido.',
  GENERIC_DECLINE: 'O cartão foi recusado. Tente outro cartão.',
  DEFAULT: 'Não foi possível validar o cartão. Verifique os dados e tente novamente.',
};

/**
 * Recebe o erro (AxiosError) de uma chamada à API do Asaas e retorna
 * { status: 'DECLINED' | 'ERROR', message } — nunca vaza detalhes internos.
 */
function translateAsaasError(error) {
  const asaasErrors = error?.response?.data?.errors;

  if (Array.isArray(asaasErrors) && asaasErrors.length > 0) {
    const code = asaasErrors[0].code;
    const message = ERROR_MESSAGES[code] || ERROR_MESSAGES.DEFAULT;
    return { status: 'DECLINED', message, code };
  }

  return { status: 'ERROR', message: ERROR_MESSAGES.DEFAULT };
}

module.exports = { translateAsaasError };
