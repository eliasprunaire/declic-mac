// Coordonnées de la scène fictive dessinée par Tools/Demo.swift.
const zone = (x, y, w, h) => ({ x: x / 1920, y: y / 1080, w: w / 1920, h: h / 1080 })
export function exemple(assets) {
  return {
    version: 1,
    title: 'Refuser l’accès à la caméra',
    author: 'Luciole · Studio fictif',
    assets,
    steps: [
      {
        id: 'camera',
        asset: 'start',
        title: 'Lancez le test de la caméra.',
        note: 'Cliquez sur « Tester » à la ligne 02. La caméra reste éteinte pendant tout l’exercice.',
        target: zone(1630, 648, 183, 72),
        trap: {
          box: zone(1630, 804, 183, 72),
          text: 'Le bouton de la ligne 03 teste le microphone. Remontez à la ligne Caméra, juste au-dessus.'
        },
        masks: []
      },
      {
        id: 'application',
        asset: 'ask',
        title: 'Qui demande l’accès ?',
        note: 'Dans la fenêtre de demande, repérez le nom de l’application à droite de « Application ».',
        target: zone(1096, 390, 279, 74),
        trap: {
          box: zone(540, 269, 529, 84),
          text: 'Le titre indique ce que l’application veut utiliser. Son nom apparaît dans la pastille verte.'
        },
        masks: []
      },
      {
        id: 'memoriser',
        asset: 'ask',
        title: 'Le choix sera-t-il mémorisé ?',
        note: 'Repérez la case cochée « Mémoriser ce choix ». Luciole retiendra la décision dans cette simulation.',
        target: zone(541, 582, 365, 69),
        trap: {
          box: zone(544, 704, 832, 96),
          text: 'Les deux boutons servent à répondre. La case qui mémorise le choix se trouve juste au-dessus.'
        },
        masks: []
      },
      {
        id: 'refus',
        asset: 'ask',
        title: 'Refusez la demande.',
        note: 'La photo est déjà dans le studio. Vous pouvez terminer sans activer la caméra.',
        target: zone(544, 704, 397, 96),
        trap: {
          box: zone(983, 704, 393, 96),
          text: '« Autoriser » donnerait accès à la caméra. Pour la laisser éteinte, choisissez « Refuser » à gauche.'
        },
        masks: []
      },
      {
        id: 'resultat',
        asset: 'end',
        title: 'Vérifiez le résultat.',
        note: 'Sur la ligne 02, trouvez la mention « Caméra bloquée ». Le refus a été pris en compte.',
        target: zone(1306, 649, 274, 70),
        trap: {
          box: zone(1630, 648, 183, 72),
          text: 'Ce bouton relancerait le test. Le résultat apparaît à sa gauche, sur la même ligne.'
        },
        masks: []
      }
    ]
  }
}
