require('dotenv').config();

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');

const paymentsRouter = require('./routes/payments');

const app = express();

app.use(helmet());
app.use(cors({ origin: process.env.ALLOWED_ORIGIN || '*' }));
app.use(express.json({ limit: '20kb' })); // payload pequeno: não há upload de arquivos aqui

// Nunca logar corpo de requisições desta rota (contém dados de cartão).
app.use('/api/payments', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

app.use('/api/payments', paymentsRouter);

// Serve o formulário estático (opcional — pode ser servido por outro front-end).
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/health', (req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT} [ambiente Asaas: ${process.env.ASAAS_ENV || 'sandbox'}]`);
});
