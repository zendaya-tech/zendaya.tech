# 🌓 Système de Thème Dark/Light - Zendaya Technology

## Vue d'ensemble

Le site dispose maintenant d'un système de thème complet avec basculement entre mode sombre (dark) et mode clair (light).

## 🎨 Thèmes Disponibles

### 🌙 Dark Theme (Par défaut)
- **Fond** : Dégradé sombre (#080810 → #0f0f1a)
- **Texte** : Blanc cassé (#f8fafc)
- **Cartes** : Glassmorphism avec fond semi-transparent
- **Ambiance** : Moderne, tech, premium

### ☀️ Light Theme
- **Fond** : Dégradé clair (#ffffff → #f1f5f9)
- **Texte** : Bleu foncé (#0f172a)
- **Cartes** : Fond blanc avec légère opacité
- **Ambiance** : Propre, aéré, professionnel

## 🔘 Bouton Toggle

### Position
- **Desktop** : Header, à droite des icônes sociales
- **Mobile** : Header, entre les icônes et le menu hamburger

### Design
```css
Taille: 50x50px (44x44px sur mobile)
Forme: Cercle
Fond: Glassmorphism avec blur
Bordure: 1px solid avec couleur adaptative
```

### Icônes
- **Mode Dark** : 🌙 Lune (visible)
- **Mode Light** : ☀️ Soleil (visible)
- **Animation** : Rotation 360° + scale au clic

### Effets
- Hover: Gradient purple/cyan + scale(1.05)
- Click: Rotation 360° + scale(1.1)
- Transition: 0.4s cubic-bezier

## 🎨 Variables CSS

### Dark Theme
```css
--dark-bg: #0f0f1a
--darker-bg: #080810
--text-primary: #f8fafc
--text-secondary: #94a3b8
--glass-bg: rgba(255, 255, 255, 0.02)
--shadow-card: 0 25px 50px -12px rgba(0, 0, 0, 0.5)
```

### Light Theme
```css
--dark-bg: #f1f5f9
--darker-bg: #ffffff
--text-primary: #0f172a
--text-secondary: #475569
--glass-bg: rgba(255, 255, 255, 0.9)
--shadow-card: 0 25px 50px -12px rgba(0, 0, 0, 0.08)
```

## 💾 Persistance

### LocalStorage
- **Clé** : `theme`
- **Valeurs** : `'dark'` ou `'light'`
- **Comportement** : Le choix est sauvegardé et restauré au rechargement

### Code JavaScript
```javascript
// Récupération du thème sauvegardé
const currentTheme = localStorage.getItem('theme') || 'dark';
html.setAttribute('data-theme', currentTheme);

// Sauvegarde du nouveau thème
localStorage.setItem('theme', newTheme);
```

## 🔄 Transitions

### Éléments Animés
- **Background** : 0.5s ease
- **Couleurs de texte** : 0.3s ease
- **Cartes et composants** : Héritent des transitions
- **Bouton toggle** : 0.4s cubic-bezier

### Smooth Switching
Tous les éléments utilisent les variables CSS, donc le changement est instantané et fluide sur tous les composants.

## 📱 Responsive

### Desktop
```
[Logo] Zendaya Technology    🎵 📘 💼 🐙  [🌙]  [☰]
```

### Mobile
```
[Logo] Zendaya    [🌙]  [☰]
```

## 🎯 Composants Affectés

### Tous les éléments utilisent les variables CSS :
- ✅ Header & Navigation
- ✅ Hero Section
- ✅ Boutons (CTA)
- ✅ Cartes de Services
- ✅ Section Vidéos
- ✅ Footer
- ✅ Animations de fond
- ✅ Ombres et glows

## 🔧 Implémentation Technique

### HTML
```html
<button class="theme-toggle" id="themeToggle" aria-label="Changer de thème">
    <i class="fas fa-sun"></i>
    <i class="fas fa-moon"></i>
</button>
```

### CSS
```css
[data-theme="light"] {
    --dark-bg: #f1f5f9;
    --text-primary: #0f172a;
    /* ... autres variables ... */
}
```

### JavaScript
```javascript
themeToggle.addEventListener('click', () => {
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
});
```

## 🎨 Palette de Couleurs

### Couleurs Communes (Identiques dans les 2 thèmes)
```css
--primary-purple: #6366f1
--neon-purple: #7c3aed
--electric-purple: #8b5cf6
--accent-cyan: #0ea5e9
--accent-pink: #d946ef
--accent-lilac: #c4b5fd
```

### Couleurs Adaptatives
- **Fond** : Sombre ↔ Clair
- **Texte** : Clair ↔ Sombre
- **Glassmorphism** : Opacité ajustée
- **Ombres** : Intensité réduite en light

## ✨ Avantages

1. **Accessibilité** : Choix de contraste selon préférence
2. **Confort visuel** : Mode sombre pour la nuit, clair pour le jour
3. **Moderne** : Feature attendue sur les sites premium
4. **Persistance** : Le choix est mémorisé
5. **Performance** : Utilisation de CSS variables (pas de rechargement)

## 🚀 Utilisation

1. **Cliquer sur le bouton** 🌙/☀️ dans le header
2. **Le thème change instantanément**
3. **Le choix est sauvegardé automatiquement**
4. **Au prochain visit, le thème choisi est restauré**

## 🎭 Animations

### Au clic sur le toggle
```css
transform: rotate(360deg) scale(1.1)
transition: 0.4s cubic-bezier
```

### Icônes
- Rotation et scale pour l'icône sortante
- Rotation inverse et scale pour l'icône entrante
- Transition fluide entre les deux états

## 📊 Statistiques

- **Variables CSS** : 15+ variables adaptatives
- **Transitions** : 5+ éléments animés
- **Taille du bouton** : 50x50px (desktop), 44x44px (mobile)
- **Temps de transition** : 0.3-0.5s
- **Persistance** : LocalStorage

---

**Thème Dark/Light implémenté** 🌓
**Transitions fluides** ✨
**Persistance activée** 💾
