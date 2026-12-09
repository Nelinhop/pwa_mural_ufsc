const express = require('express');
const mongoose = require('mongoose');
const webpush = require('web-push');
const path = require('path');
const chaves = require('./chaves.json');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Configuração VAPID para Web Push
webpush.setVapidDetails(
  'mailto:neliopaganineto@gmail.com',
  chaves.publicKey,
  chaves.privateKey
);

// Conexão com o MongoDB
mongoose.connect('mongodb://127.0.0.1:27017/mural_ufsc')
  .then(() => console.log('MongoDB conectado'))
  .catch(err => console.error('Erro MongoDB:', err));

// Schemas do Banco de Dados
const EstudanteSchema = new mongoose.Schema({
  identificador: { type: String, required: true, unique: true },
  categorias: { type: [String], default: [] },
  pushSubscription: { type: Object, default: null }
});

const PublicacaoSchema = new mongoose.Schema({
  categoria: { type: String, required: true },
  texto: { type: String, required: true },
  dataCriacao: { type: Date, default: Date.now }
});

const Estudante = mongoose.model('Estudante', EstudanteSchema);
const Publicacao = mongoose.model('Publicacao', PublicacaoSchema);

const CATEGORIAS_VALIDAS = [
  'moradia',
  'itens para doação',
  'notícias',
  'eventos',
  'estágios',
  'oportunidades em projetos',
  'outros'
];

// --- ROTAS DA APLICAÇÃO PWA (ESTUDANTES) ---

// 1. Fornece a chave pública VAPID para o navegador registrar o Push
app.get('/api/vapid-public-key', (req, res) => {
  res.json({ publicKey: chaves.publicKey });
});

// 2. Busca ou cria perfil do estudante pelo identificador
app.get('/api/estudantes/:id', async (req, res) => {
  try {
    let estudante = await Estudante.findOne({ identificador: req.params.id });
    if (!estudante) {
      estudante = await Estudante.create({ identificador: req.params.id, categorias: [] });
    }
    res.json(estudante);
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao buscar estudante' });
  }
});

// 3. Salva preferências de categorias e assinatura Push do estudante
app.post('/api/estudantes/:id/preferencias', async (req, res) => {
  try {
    const { categorias, pushSubscription } = req.body;
    const updateData = { categorias };
    if (pushSubscription) {
      updateData.pushSubscription = pushSubscription;
    }

    const estudante = await Estudante.findOneAndUpdate(
      { identificador: req.params.id },
      updateData,
      { new: true, upsert: true }
    );
    res.json(estudante);
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao salvar preferências' });
  }
});

// 4. Lista publicações filtradas pelas categorias de interesse do estudante
app.get('/api/publicacoes', async (req, res) => {
  try {
    const { categorias } = req.query; // Ex: ?categorias=moradia,estágios
    if (!categorias) return res.json([]);

    const listaCategorias = categorias.split(',');
    const publicacoes = await Publicacao.find({
      categoria: { $in: listaCategorias }
    }).sort({ dataCriacao: -1 });

    res.json(publicacoes);
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao buscar publicações' });
  }
});

// --- ROTA ADMINISTRATIVA (LINHA DE COMANDO) ---

// 5. Cadastra nova publicação e dispara Push Notifications aos interessados
app.post('/api/admin/publicacoes', async (req, res) => {
  try {
    const { categoria, texto } = req.body;

    // 1. Validação
    if (!categoria || !texto || !CATEGORIAS_VALIDAS.includes(categoria.toLowerCase())) {
      return res.status(400).json({
        erro: 'Dados inválidos. Categorias aceitas: ' + CATEGORIAS_VALIDAS.join(', ')
      });
    }

    const catNormalizada = categoria.toLowerCase();

    // 2. Armazena no MongoDB
    const novaPub = await Publicacao.create({
      categoria: catNormalizada,
      texto
    });

    // 3. Identifica estudantes interessados com subscription ativa
    const interessados = await Estudante.find({
      categorias: catNormalizada,
      pushSubscription: { $ne: null }
    });

    // 4. Envia Push Notification para cada estudante interessado
    const payload = JSON.stringify({
      title: `Novo anúncio de ${catNormalizada}!`,
      body: texto,
      categoria: catNormalizada
    });

    const envios = interessados.map(est =>
      webpush.sendNotification(est.pushSubscription, payload).catch(err => {
        console.error(`Falha ao enviar push para ${est.identificador}:`, err.statusCode);
      })
    );

    await Promise.all(envios);

    res.status(201).json({
      mensagem: 'Publicação cadastrada e notificações disparadas.',
      publicacao: novaPub,
      notificados: interessados.length
    });
  } catch (err) {
    res.status(500).json({ erro: 'Erro interno ao processar publicação' });
  }
});

const PORT = 5000;
app.listen(PORT, () => console.log(`Servidor rodando na porta ${PORT}`));