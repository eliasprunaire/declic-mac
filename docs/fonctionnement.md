[Déclic](../README.md) / Fonctionnement

# Comment Déclic fabrique un exercice

Chaque étape associe une image à une consigne. Pour demander un geste, l’auteur ajoute une ou deux zones sur l’image. Le lecteur compare la position du clic à ces zones. Il peut ainsi expliquer une erreur et laisser la personne réessayer sans accéder à l’application représentée.

```text
Vidéo -> Choix des instants     Captures
                |                  |
                +--------+---------+
                         |
              Reconnaissance du texte
                         |
                      Montage
                         |
          +--------------+------------+
          |                           |
     Enregistrer                  Exporter
          |                           |
    Projet .declic             Images masquées
 Images non masquées            et consignes
                                /         \
                          Lecteur HTML   PDF
```

[Guide d’utilisation](guide.md) · [Formats et limites](#formats-et-limites) · [Contribuer](#contribuer)

## De la vidéo aux images

[Media.swift](../Core/Media.swift) utilise AVFoundation pour échantillonner le film. [Scenes.swift](../Core/Scenes.swift) compare la luminosité des pixels sur des images réduites. Quand plusieurs images se ressemblent, Déclic propose un instant au milieu de cette pause. Il privilégie les changements importants pour la sélection initiale.

Si la vidéo ne marque aucune pause, Déclic propose des instants répartis sur sa durée. Un menu ouvert brièvement peut passer entre deux images analysées. Dans ce cas, déplacez le curseur et choisissez **Garder cet instant**.

Après la sélection, Déclic extrait les images retenues. Le projet peut se rouvrir sans le film d’origine.

## Comment Déclic distingue trois boutons « Tester »

1. **Reconnaissance.** Sur le Mac, Vision lit le français et l’anglais. Déclic associe chaque ligne reconnue à sa position sur l’image. Il repère aussi certaines adresses électroniques, certains numéros de téléphone, chemins de dossiers personnels et identifiants. [L’import](../Web/imports.js) ajoute des masques sur les mentions détectées.
2. **Correspondance.** Pour la consigne *Sur la ligne Caméra, cliquez sur « Tester »*, [script.js](../Web/script.js) cherche le texte entre guillemets. Il ignore les différences de casse et d’accentuation. Il exclut les lignes signalées comme sensibles ou touchées par un masque.
3. **Classement.** Les trois boutons de Luciole portent le même nom. Le mot *Caméra* sur la même ligne favorise le deuxième bouton. L’ordre des images compte aussi. L’auteur peut retenir une autre proposition dans [la fenêtre de vérification](../Web/scriptDialog.js).

La [définition de l’exercice](../Assets/exercice.mjs) montre comment enregistrer une cible et une fausse piste. Les coordonnées sont des fractions de la largeur et de la hauteur de l’image. Le [lecteur](../Web/reader.js) peut donc retrouver les zones après un zoom ou un changement de taille de la fenêtre.

## Du projet aux fichiers partagés

La fenêtre de montage repose sur [WebKit](../App/Declic.swift). Le [code Swift](../App/Bridge.swift) ouvre les sélecteurs de fichiers et prend en charge les lectures et écritures sur le Mac.

| Donnée | Projet `.declic` | HTML et PDF |
| --- | --- | --- |
| Images importées | Avant masquage, avec les zones modifiables | Avec les masques intégrés aux pixels |
| Texte reconnu et positions des lignes | Conservés pour le montage, sauf le texte des mentions signalées | Aucun index de reconnaissance |
| Titre, signature, consignes et corrections | Modifiables | Lisibles par le destinataire |
| Vidéo complète | Absente | Absente |

Pour exporter, [exchange.js](../Web/exchange.js) redessine chaque image et recouvre les zones masquées avant de réencoder les pixels. [model.js](../Web/model.js) sélectionne les données à transmettre. Les étapes qui utilisent la même image avec les mêmes masques partagent une seule copie dans le lecteur.

- **HTML.** [L’assembleur](../Tools/assemble.mjs) regroupe les styles et le code du lecteur. Déclic y insère les images et les étapes. Le fichier fonctionne hors ligne. La progression reste en mémoire pendant la lecture.
- **PDF.** [Brochure.swift](../Core/Brochure.swift) compose une page A4 paysage par étape à partir des mêmes données. Le détail agrandi provient de l’image déjà masquée.

La reconnaissance peut manquer une information privée. Un nom recopié dans une consigne reste visible même si l’image est masquée. [Vérifications avant l’envoi](guide.md#avant-lenvoi).

## Formats et limites

| Élément | Limite et conséquence |
| --- | --- |
| Vidéo | MP4, MOV ou M4V selon les codecs du Mac. En cas d’échec de lecture, essayez un MP4 en H.264. |
| Analyse d’un film | Environ quatre images par seconde, au plus 720 images analysées et 32 instants proposés. Sur les films longs, l’intervalle entre deux échantillons augmente. |
| Image | PNG, JPEG, HEIC, HEIF, WebP, TIFF ou BMP. Le grand côté mesure au plus 2 560 pixels après import. La transparence devient blanche. Les grandes images peuvent être recompressées en JPEG. |
| Montage | 80 étapes par guide et 140 caractères par consigne. Répartissez les longues procédures entre plusieurs guides. |
| Taille | 110 Mio pour le cumul des images encodées à l’import, 118 Mio pour les images après masquage et 120 Mio pour le projet enregistré. Les images encodées peuvent prendre plus de place que les fichiers d’origine. |

## Contribuer

Pour reproduire un problème, utilisez de préférence **Aide → Reprendre l’exercice Luciole**. Dans un [signalement sur GitHub](https://github.com/eliasprunaire/declic-mac/issues/new), précisez la version de macOS, les gestes, le résultat attendu et le résultat observé. Gardez les projets modifiables et les vidéos personnelles hors du dépôt et des signalements.

### Construire et vérifier

Suivez les [instructions de compilation](../README.md#installation). La compilation utilise les modules intégrés à Node.js. Elle ne demande aucun paquet npm. Pour la vérification complète, prévoyez aussi `oxlint` et `oxfmt`. Exécutez la commande à la racine du dépôt, dans une session graphique ouverte.

```sh
make verify
```

Le [Makefile](../Makefile) lance les contrôles du code, les tests JavaScript et Swift, les essais en fenêtre et la vérification de l’application signée localement. Les [tests de distribution](../Tests/distribution.mjs) examinent les exécutables, les exercices autonomes, le PDF et les ressources incluses.

| Pour examiner… | Ouvrez après la vérification |
| --- | --- |
| Le parcours en cinq étapes | `.build/controls/Luciole.html` |
| Le tutoriel de montage | `.build/controls/Prise en main.html` |
| Le document imprimable | `.build/controls/Luciole.pdf` |
| Les écrans du montage et du lecteur | `.build/controls/studio.png` et `.build/controls/explication.png` |

### Origine des exemples

[Demo.swift](../Tools/Demo.swift) dessine les trois écrans de Luciole, le paysage et le pointeur. Le programme produit un film muet de vingt secondes. [Example.swift](../Tools/Example.swift) en extrait les images. Pour le tutoriel, [Tour.swift](../Tests/Tour.swift) capture la fenêtre de test pendant les treize étapes du montage. Les essais sur petit écran utilisent une fenêtre WebKit redimensionnée sur Mac.

Pour chaque pull request vers `main`, [GitHub Actions](../.github/workflows/ci.yml) exécute les tests sur Apple Silicon et Intel. Les outils de test ciblent le processeur du Mac qui les exécute. L’application livrée cible toujours Apple Silicon. Le workflow refuse les projets `.declic` et les vidéos MP4, MOV et M4V suivis par Git. Il ne publie aucun fichier de compilation.

---

[Retour à Déclic](../README.md) · [Créer un guide](guide.md)
