#!/usr/bin/env node

// Uso: node cli/mural.js <categoria> "<texto>"
if (process.argv.length !== 4) {
  console.log('Forma de usar:');
  console.log('node cli/mural.js <categoria> "<conteudo>"');
  process.exit(1);
}

const categoria = process.argv[2];
const texto = process.argv[3];

async function cadastrarPublicacao(categoria, texto) {
  try {
    const resposta = await fetch('http://localhost:5000/api/admin/publicacoes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ categoria, texto })
    });

    const dados = await resposta.json();

    if (!resposta.ok) {
      console.error('Erro:', dados.erro);
      process.exit(1);
    }

    console.log('Sucesso:', dados.mensagem);
    console.log(`Estudantes notificados: ${dados.notificados}`);
  } catch (erro) {
    console.error('Falha na comunicação com o servidor:', erro.message);
  }
}

cadastrarPublicacao(categoria, texto);