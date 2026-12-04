// O painel fica preso à aba em que a pessoa clicou: em outra aba ele some, e volta
// quando ela retorna. Por isso não há painel padrão no manifest.json.

chrome.action.onClicked.addListener((aba) => {
  // Sem `await` antes do `open`: o Chrome só abre o painel em resposta direta ao clique.
  chrome.sidePanel.setOptions({ tabId: aba.id, path: `painel.html?aba=${aba.id}`, enabled: true });
  chrome.sidePanel.open({ tabId: aba.id });
});
