const CATEGORIAS = [
  'moradia',
  'itens para doação',
  'notícias',
  'eventos',
  'estágios',
  'oportunidades em projetos',
  'outros'
];

let estudanteAtual = null;
let swRegistration = null;

// Converte chave VAPID base64 para Uint8Array (exigido pelo PushManager)
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map(char => char.charCodeAt(0)));
}

// Registra o Service Worker ao carregar a página
window.addEventListener('load', async () => {
  if ('serviceWorker' in navigator) {
    swRegistration = await navigator.serviceWorker.register('/sw.js');
  }
  renderizarCheckboxes();

  const idSalvo = localStorage.getItem('mural_estudante_id');
  if (idSalvo) {
    carregarPerfil(idSalvo);
  }
});

function renderizarCheckboxes() {
  const container = document.getElementById('lista-checkboxes');
  container.innerHTML = CATEGORIAS.map(cat => `
    <label class="checkbox-item">
      <input type="checkbox" value="${cat}" class="chk-categoria">
      <span>${cat}</span>
    </label>
  `).join('');
}

document.getElementById('btn-entrar').addEventListener('click', () => {
  const id = document.getElementById('input-id').value.trim();
  if (!id) return alert('Informe seu identificador.');
  localStorage.setItem('mural_estudante_id', id);
  carregarPerfil(id);
});

document.getElementById('btn-sair').addEventListener('click', () => {
  localStorage.removeItem('mural_estudante_id');
  document.getElementById('tela-mural').classList.add('hidden');
  document.getElementById('tela-login').classList.remove('hidden');
});

async function carregarPerfil(id) {
  const res = await fetch(`/api/estudantes/${encodeURIComponent(id)}`);
  estudanteAtual = await res.json();

  document.getElementById('lbl-usuario').textContent = estudanteAtual.identificador;
  document.getElementById('tela-login').classList.add('hidden');
  document.getElementById('tela-mural').classList.remove('hidden');

  // Marca os checkboxes salvos
  document.querySelectorAll('.chk-categoria').forEach(chk => {
    chk.checked = estudanteAtual.categorias.includes(chk.value);
  });

  carregarPublicacoes(estudanteAtual.categorias);
}

document.getElementById('btn-salvar').addEventListener('click', async () => {
  const selecionadas = Array.from(document.querySelectorAll('.chk-categoria:checked'))
    .map(chk => chk.value);

  let pushSubscription = null;

  // Solicita permissão de notificação e gera subscription
  if ('Notification' in window && swRegistration) {
    const permissao = await Notification.requestPermission();
    if (permissao === 'granted') {
      const resKey = await fetch('/api/vapid-public-key');
      const { publicKey } = await resKey.json();

      pushSubscription = await swRegistration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey)
      });
    }
  }

  const res = await fetch(`/api/estudantes/${encodeURIComponent(estudanteAtual.identificador)}/preferencias`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      categorias: selecionadas,
      pushSubscription
    })
  });

  estudanteAtual = await res.json();
  alert('Preferências salvas com sucesso!');
  carregarPublicacoes(estudanteAtual.categorias);
});

async function carregarPublicacoes(categorias) {
  const container = document.getElementById('lista-publicacoes');
  if (!categorias || categorias.length === 0) {
    container.innerHTML = '<p>Selecione ao menos uma categoria acima para ver os anúncios.</p>';
    return;
  }

  const query = encodeURIComponent(categorias.join(','));
  const res = await fetch(`/api/publicacoes?categorias=${query}`);
  const publicacoes = await res.json();

  if (publicacoes.length === 0) {
    container.innerHTML = '<p>Nenhuma publicação encontrada nas categorias selecionadas.</p>';
    return;
  }

  container.innerHTML = publicacoes.map(pub => `
    <div class="pub-item">
      <div class="pub-categoria">${pub.categoria}</div>
      <div class="pub-texto">${pub.texto}</div>
      <div class="pub-data">${new Date(pub.dataCriacao).toLocaleString('pt-BR')}</div>
    </div>
  `).join('');
}