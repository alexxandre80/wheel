# 🎯 Roue de la fortune

Une application web interactive de roue de la fortune pour sélectionner aléatoirement des participants.

🌐 **Démo en ligne** : [https://alexxandre80.github.io/wheel/](https://alexxandre80.github.io/wheel/)

## ✨ Fonctionnalités

- 🎲 **Roue interactive** : Animation fluide avec rotation automatique
- 👥 **Gestion des participants** : Ajout individuel ou en masse
- 📊 **Système de scores** : Suivi des tirages par participant
- 🎨 **Thèmes** : Mode clair/sombre
- 📺 **Mode TV** : Affichage plein écran pour les présentations
- 🔊 **Sons** : Effets sonores pour le tirage (avec option mute)
- 💾 **Sauvegarde automatique** : État sauvegardé automatiquement sur le serveur
- 📤 **Import/Export JSON** : Sauvegarde et restauration de la configuration
- 🎯 **Tirages uniques** : Option pour éviter de retirer le même participant deux fois de suite
- 🔄 **Multiplicateur de participants** : Chaque participant apparaît plusieurs fois dans la roue pour plus de suspense

## 🚀 Installation

### Option 1 : GitHub Pages (Recommandé pour la démo)

1. Allez dans les **Settings** de votre repository GitHub
2. Dans la section **Pages**, sélectionnez la branche `main` (ou `master`)
3. Cliquez sur **Save**
4. Votre site sera accessible à : `https://votre-username.github.io/wheel/`

**Note** : Sur GitHub Pages, la sauvegarde utilise le localStorage du navigateur (pas de PHP nécessaire).

### Option 2 : Serveur local avec PHP

1. Clonez le repository :
```bash
git clone https://github.com/votre-username/wheel.git
cd wheel
```

2. Placez les fichiers dans un serveur web avec PHP (Apache, Nginx, etc.)

3. Assurez-vous que le dossier `data/` est accessible en écriture pour la sauvegarde

4. Ouvrez `index.html` dans votre navigateur

**Note** : Le projet détecte automatiquement si PHP est disponible et utilise localStorage en fallback.

## 📋 Prérequis

- Serveur web avec PHP 7.0+
- Navigateur moderne (Chrome, Firefox, Safari, Edge)

## 🎮 Utilisation

1. **Ajouter des participants** : Utilisez le champ de saisie ou collez une liste de noms
2. **Lancer la roue** : Cliquez sur "Lancer la roue" ou appuyez sur la barre d'espace
3. **Consulter les scores** : Les scores sont affichés automatiquement dans le tableau
4. **Réinitialiser** : Utilisez "Réinitialiser les participants" pour commencer une nouvelle manche

## ⌨️ Raccourcis clavier

- `Espace` : Lancer la roue
- `T` : Activer/désactiver le mode TV
- `M` : Activer/désactiver le son

## 🛠️ Technologies

- HTML5 / CSS3
- JavaScript (Vanilla)
- PHP (pour la sauvegarde serveur)
- Canvas API (pour le dessin de la roue)

## 📝 Licence

Ce projet est libre d'utilisation.
