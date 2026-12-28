<h1 align="center">
  <img src="docs/images/declic.svg" width="100%" alt="Déclic">
</h1>

<p align="center">
  <strong>Transformez vos captures d’écran et vos vidéos en exercices interactifs.</strong><br>
  Créez le guide sur Mac. Partagez un seul fichier HTML, lisible hors ligne dans un navigateur.
</p>

<p align="center">
  <a href="#installation"><img src="docs/images/macos.svg" alt="macOS 14 ou version ultérieure sur Mac avec puce Apple"></a>
  <a href="https://github.com/eliasprunaire/declic-mac/actions/workflows/ci.yml"><img src="https://github.com/eliasprunaire/declic-mac/actions/workflows/ci.yml/badge.svg?event=pull_request" alt="État des tests macOS sur les pull requests"></a>
</p>

<p align="center">
  <a href="#installation">Installation</a> ·
  <a href="docs/guide.md">Guide illustré</a> ·
  <a href="docs/fonctionnement.md">Fonctionnement</a>
</p>

![Déclic en mode montage. Le bouton Tester de la caméra est encadré en vert. Celui du microphone est marqué comme fausse piste.](docs/images/studio.png)

## Trois boutons « Tester »

Dans **Luciole**, le studio photo fictif fourni avec Déclic, vous devez lancer le test de la caméra. **Choisissez une ligne** pour lire la réponse du mode guidé.

<details>
<summary><strong>01 · Photos</strong></summary>

> Essayez dans le cadre vert. Vous pouvez aussi agrandir l’image.

</details>

<details>
<summary><strong>02 · Caméra</strong></summary>

> C’est le bon endroit.

À l’étape suivante, repérez le nom de l’application qui demande l’accès à la caméra.

</details>

<details>
<summary><strong>03 · Microphone</strong></summary>

> Le bouton de la ligne 03 teste le microphone. Remontez à la ligne Caméra, juste au-dessus.

![Dans le lecteur, un clic sur le bouton du microphone affiche la correction sous la capture. La personne peut réessayer.](docs/images/explication.png)

</details>

La ligne **Microphone** illustre la fonction **Fausse piste**. Vous anticipez une erreur précise et écrivez la correction. Votre proche peut se tromper, comprendre pourquoi et réessayer sur l’image, sans changer ses réglages.

- **Au montage**, choisissez les instants utiles d’une vidéo ou déposez des captures. Déclic peut [repérer les boutons cités dans vos consignes](docs/guide.md#2-placer-les-cibles).
- **Dans le navigateur**, la personne clique ou fait glisser un élément. Elle peut cacher les indices et reprendre uniquement les gestes difficiles.
- **Sur papier**, le PDF présente chaque étape sur une page A4 avec un agrandissement du geste.

## Installation

Seule la personne qui prépare le guide a besoin de Déclic. L’application traite les images sur le Mac, sans compte ni autorisation d’enregistrer l’écran.

Pour utiliser Déclic, il faut un **Mac avec puce Apple sous macOS 14 ou ultérieur**. La compilation nécessite les outils de développement d’Apple et Node.js.

[Téléchargez les sources](https://github.com/eliasprunaire/declic-mac/archive/refs/heads/main.zip) et décompressez-les. Ouvrez un terminal dans le dossier du [Makefile](Makefile). Gardez votre session graphique ouverte pendant la création du tutoriel.

```sh
make app
```

```sh
open ".build/Déclic.app"
```

L’application est signée localement. Le dépôt ne fournit pas de version notariée par Apple.

À l’ouverture, cliquez sur **Essayer** pour parcourir les cinq étapes de Luciole. Pour créer votre propre exercice, choisissez **Aide → Créer mon premier guide**.

> [!IMPORTANT]
> **Partagez le HTML ou le PDF. Gardez le projet `.declic` privé.** Il contient les images avant masquage et le texte reconnu. [Vérifier le guide avant l’envoi](docs/guide.md#avant-lenvoi).

---

<p align="center">
  <a href="docs/guide.md#raccourcis">Raccourcis</a> ·
  <a href="docs/fonctionnement.md#contribuer">Contribuer</a> ·
  <a href="https://github.com/eliasprunaire/declic-mac/issues/new">Signaler un problème</a>
</p>
